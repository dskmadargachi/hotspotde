/**
 * DRAFT ONLY — not wired into apps/edge-worker. Review before integrating.
 *
 * Polling OTP job queue replacing the WA_SERVICE_URL/ngrok push model:
 *   POST /api/wa/jobs/claim     app polls (~2.5s), x-api-secret required
 *   POST /api/wa/jobs/:id/ack   app reports sent/failed, idempotent
 *   enqueueOtpJob + waitForAck  used inside existing POST /api/otp/request
 *
 * Storage: D1 binding OTP_DB (see schema.sql). Payload is AES-GCM
 * encrypted with a key derived from WA_API_SECRET so D1 never holds a
 * plaintext OTP/message. OTP codes and full numbers are never logged.
 */

// Minimal structural types so this draft typechecks standalone; replace
// with the real Env from apps/edge-worker/src/types.ts on integration
// (add `OTP_DB: D1Database` there and a [[d1_databases]] binding).
interface D1Prepared {
  bind(...values: unknown[]): D1Prepared;
  first<T>(): Promise<T | null>;
  run(): Promise<{ meta: { changes: number } }>;
}
interface D1Like {
  prepare(sql: string): D1Prepared;
}
export interface QueueEnv {
  OTP_DB: D1Like;
  WA_API_SECRET?: string;
}

const JOB_TTL_MS = 120_000; // claimable for 2 min; OTP itself valid 5 min
const CLAIM_LEASE_MS = 30_000;
const WAIT_FOR_ACK_MS = 25_000;

const enc = new TextEncoder();
const dec = new TextDecoder();

function timingSafeEqual(a: string, b: string): boolean {
  // Hash-then-compare so lengths always match (same approach as the
  // existing wa-baileys-otp server). Workers: use crypto.subtle digest.
  let diff = a.length ^ b.length;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export function requireWaSecret(env: QueueEnv, req: Request): boolean {
  const provided = req.headers.get("x-api-secret") ?? "";
  return Boolean(env.WA_API_SECRET) && timingSafeEqual(provided, env.WA_API_SECRET as string);
}

async function payloadKey(secret: string): Promise<CryptoKey> {
  const material = await crypto.subtle.digest("SHA-256", enc.encode(`hotspotde-otp-job:${secret}`));
  return crypto.subtle.importKey("raw", material, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function encryptPayload(secret: string, phone: string, message: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await payloadKey(secret),
    enc.encode(JSON.stringify({ phone, message })),
  );
  const bytes = new Uint8Array(iv.length + ct.byteLength);
  bytes.set(iv, 0);
  bytes.set(new Uint8Array(ct), iv.length);
  return btoa(String.fromCharCode(...bytes));
}

export function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  return d.length >= 4 ? `${d.slice(0, 2)}******${d.slice(-4)}` : "****";
}

/** Called from /api/otp/request after existing rate-limit checks pass. */
export async function enqueueOtpJob(
  env: QueueEnv, phone: string, message: string,
): Promise<string> {
  if (!env.WA_API_SECRET) throw new Error("WA_API_SECRET is not configured");
  const now = Date.now();
  const id = crypto.randomUUID();
  // Opportunistic sweep so the table stays tiny without a cron.
  await env.OTP_DB.prepare(
    "DELETE FROM otp_jobs WHERE expires_at < ? AND status IN ('pending','claimed','expired')",
  ).bind(now).run();
  await env.OTP_DB.prepare(
    `INSERT INTO otp_jobs (id, phone_masked, payload_enc, status, created_at, expires_at)
     VALUES (?, ?, ?, 'pending', ?, ?)`,
  ).bind(id, maskPhone(phone), await encryptPayload(env.WA_API_SECRET, phone, message),
    now, now + JOB_TTL_MS).run();
  return id;
}

export type AckOutcome = "sent" | "failed" | "timeout";

/**
 * Wait for the app to ack. On "sent" the caller stores the OTP hash in
 * Neon and consumes the rate-limit slot (today's semantics). On
 * "failed"/"timeout" the caller stores nothing and returns 503.
 */
export async function waitForAck(env: QueueEnv, jobId: string): Promise<AckOutcome> {
  const deadline = Date.now() + WAIT_FOR_ACK_MS;
  while (Date.now() < deadline) {
    const row = await env.OTP_DB.prepare(
      "SELECT status FROM otp_jobs WHERE id = ?",
    ).bind(jobId).first<{ status: string }>();
    if (!row) return "failed"; // swept/expired
    if (row.status === "sent") return "sent";
    if (row.status === "failed") return "failed";
    await new Promise((r) => setTimeout(r, 500));
  }
  // Give up: make sure a late claim cannot send a code the guest was
  // told failed. (If already claimed and sent, ack will still land;
  // the code is valid but the guest was told to retry — acceptable,
  // same code family, resend issues a fresh one.)
  await env.OTP_DB.prepare(
    "UPDATE otp_jobs SET status='expired' WHERE id=? AND status='pending'",
  ).bind(jobId).run();
  return "timeout";
}

interface ClaimBody { deviceId?: string; whatsappState?: string; appVersion?: string }

/** POST /api/wa/jobs/claim — returns the job JSON, or 204 when idle. */
export async function handleClaim(env: QueueEnv, req: Request): Promise<Response> {
  if (!requireWaSecret(env, req)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as ClaimBody;
  const now = Date.now();

  // Heartbeat for admin visibility ("OTP phone online? WhatsApp state?").
  if (body.deviceId) {
    await env.OTP_DB.prepare(
      `INSERT INTO wa_device_status (device_id, whatsapp_state, app_version, last_seen_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(device_id) DO UPDATE SET whatsapp_state=excluded.whatsapp_state,
         app_version=excluded.app_version, last_seen_at=excluded.last_seen_at`,
    ).bind(body.deviceId, body.whatsappState ?? "unknown", body.appVersion ?? null, now).run();
  }

  // Reclaim jobs whose lease lapsed (app died mid-send) if unexpired.
  await env.OTP_DB.prepare(
    `UPDATE otp_jobs SET status='pending', lease_until=NULL
     WHERE status='claimed' AND lease_until < ? AND expires_at > ?`,
  ).bind(now, now).run();

  const candidate = await env.OTP_DB.prepare(
    `SELECT id, payload_enc FROM otp_jobs
     WHERE status='pending' AND expires_at > ? ORDER BY created_at ASC LIMIT 1`,
  ).bind(now).first<{ id: string; payload_enc: string }>();
  if (!candidate) return new Response(null, { status: 204 });

  // Atomic claim: only one poller wins the pending -> claimed transition.
  const claimed = await env.OTP_DB.prepare(
    `UPDATE otp_jobs SET status='claimed', lease_until=?, device_id=?
     WHERE id=? AND status='pending'`,
  ).bind(now + CLAIM_LEASE_MS, body.deviceId ?? null, candidate.id).run();
  if (claimed.meta.changes === 0) return new Response(null, { status: 204 });

  // App decrypts payload_enc with the same WA_API_SECRET-derived key.
  return Response.json({ ok: true, job: { id: candidate.id, payloadEnc: candidate.payload_enc } });
}

interface AckBody { status?: string; errorCode?: string; messageId?: string }

/** POST /api/wa/jobs/:id/ack — idempotent. */
export async function handleAck(env: QueueEnv, req: Request, jobId: string): Promise<Response> {
  if (!requireWaSecret(env, req)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as AckBody;
  if (body.status !== "sent" && body.status !== "failed") {
    return Response.json({ ok: false, error: "invalid_request" }, { status: 400 });
  }
  const now = Date.now();
  // Only transition out of claimed/pending; re-ack is a no-op 200.
  await env.OTP_DB.prepare(
    `UPDATE otp_jobs SET status=?, error_code=?, message_id=?, acked_at=?,
       payload_enc=''  -- wipe ciphertext once delivered/failed
     WHERE id=? AND status IN ('pending','claimed')`,
  ).bind(body.status, body.errorCode ?? null, body.messageId ?? null, now, jobId).run();
  return Response.json({ ok: true });
}
