import { neon } from "@neondatabase/serverless";
import type { Env } from "./types";
import { sha256Hex } from "./crypto";

/**
 * Neon (serverless Postgres) access.
 * Expected schema (see database/neon-schema.sql in the monorepo root; the
 * exact columns this Worker relies on are documented in README.md):
 *   otp_codes(id, phone_e164, code_hash, session_id, expires_at, attempts, used_at, created_at)
 *   guest_sessions(id, portal_session_id, host_id, router_id, gateway_id, phone_hash,
 *                  client_mac_hash, rhid, pack_id, payment_ref, amount_paise,
 *                  host_share_paise, status, started_at, expires_at, created_at)
 *   routers(id, host_id, gateway_id, ...) — used to attribute sessions to a host
 * If DATABASE_URL is unset (local dev only), OTPs fall back to KV and guest
 * session rows are skipped — production must always set DATABASE_URL.
 */
export function getSql(env: Env) {
  if (!env.DATABASE_URL) return null;
  return neon(env.DATABASE_URL);
}

export interface OtpRow {
  id: string;
  code_hash: string;
  expires_at: string;
  attempts: number;
  used_at: string | null;
}

export async function insertOtp(
  env: Env, phone: string, codeHash: string, sessionId: string | null, expiresAt: Date,
): Promise<void> {
  const sql = getSql(env);
  if (!sql) {
    // Dev fallback: hash only, 5-min TTL in KV.
    await env.SESSIONS.put(
      `otp:${phone}`,
      JSON.stringify({ code_hash: codeHash, expires_at: expiresAt.toISOString(), attempts: 0, used_at: null }),
      { expirationTtl: 300 },
    );
    return;
  }
  await sql`
    INSERT INTO otp_codes (phone_e164, code_hash, session_id, expires_at)
    VALUES (${phone}, ${codeHash}, ${sessionId}, ${expiresAt.toISOString()})`;
}

export async function latestOtp(env: Env, phone: string): Promise<OtpRow | null> {
  const sql = getSql(env);
  if (!sql) {
    const raw = await env.SESSIONS.get(`otp:${phone}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Omit<OtpRow, "id">;
    return { id: "kv", ...parsed };
  }
  const rows = (await sql`
    SELECT id::text AS id, code_hash, expires_at, attempts, used_at
    FROM otp_codes
    WHERE phone_e164 = ${phone} AND used_at IS NULL
    ORDER BY created_at DESC
    LIMIT 1`) as OtpRow[];
  return rows[0] ?? null;
}

export async function bumpOtpAttempts(env: Env, phone: string, row: OtpRow): Promise<void> {
  const sql = getSql(env);
  if (!sql) {
    const ttl = Math.max(1, Math.floor((new Date(row.expires_at).getTime() - Date.now()) / 1000));
    await env.SESSIONS.put(`otp:${phone}`, JSON.stringify({ ...row, attempts: row.attempts + 1 }), { expirationTtl: ttl });
    return;
  }
  await sql`UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ${row.id}::uuid`;
}

export async function markOtpUsed(env: Env, phone: string, row: OtpRow): Promise<void> {
  const sql = getSql(env);
  if (!sql) {
    await env.SESSIONS.delete(`otp:${phone}`);
    return;
  }
  await sql`UPDATE otp_codes SET used_at = now() WHERE id = ${row.id}::uuid`;
}

export interface GuestSessionInsert {
  sessionId: string;
  phoneHash: string;
  packId: string;
  paymentRef: string | null;
  gateway: string;
  clientMac: string | null;
  clientIp: string | null;
  rhid?: string;
  amountInr: number;
  expiresAt: Date;
}

/** Returns true if a row was written, false if DB is unconfigured (dev). Throws on DB error. */
export async function insertGuestSession(env: Env, s: GuestSessionInsert): Promise<boolean> {
  const sql = getSql(env);
  if (!sql) return false;
  // Attribute the session to a host/router via the openNDS gateway id (if registered).
  const routers = (await sql`
    SELECT id::text AS id, host_id::text AS host_id FROM routers WHERE gateway_id = ${s.gateway} LIMIT 1`
  ) as { id: string; host_id: string }[];
  const amountPaise = Math.round(s.amountInr * 100);
  const hostSharePaise = Math.round(amountPaise * 0.3); // 30% host revenue share
  const clientMacHash = s.clientMac ? await sha256Hex(s.clientMac.toLowerCase()) : null;
  await sql`
    INSERT INTO guest_sessions
      (portal_session_id, host_id, router_id, gateway_id, phone_hash, client_mac_hash, rhid,
       pack_id, payment_ref, amount_paise, host_share_paise, status, started_at, expires_at)
    VALUES
      (${s.sessionId}, ${routers[0]?.host_id ?? null}::uuid, ${routers[0]?.id ?? null}::uuid,
       ${s.gateway}, ${s.phoneHash}, ${clientMacHash}, ${s.rhid ?? null},
       ${s.packId}, ${s.paymentRef}, ${amountPaise}, ${hostSharePaise}, 'approved',
       now(), ${s.expiresAt.toISOString()})
    ON CONFLICT (portal_session_id) DO UPDATE
      SET status = 'approved', pack_id = EXCLUDED.pack_id,
          payment_ref = EXCLUDED.payment_ref, expires_at = EXCLUDED.expires_at`;
  return true;
}

export interface GuestSessionRow {
  pack_id: string;
  amount_paise: number;
  status: string;
  started_at: string | null;
  expires_at: string | null;
  bytes_up: string;
  bytes_down: string;
  payment_ref: string | null;
  location_label: string | null;
  router_name: string | null;
  created_at: string;
}

/** A guest's own sessions, newest first. Matched by phone_hash (the JWT
 *  subject) so a guest only ever sees their own packs. Null = DB unset. */
export async function guestSessions(env: Env, phoneHash: string): Promise<GuestSessionRow[] | null> {
  const sql = getSql(env);
  if (!sql) return null;
  const rows = (await sql`
    SELECT gs.pack_id, gs.amount_paise, gs.status, gs.started_at, gs.expires_at,
           gs.bytes_up::text AS bytes_up, gs.bytes_down::text AS bytes_down,
           gs.payment_ref, gs.created_at,
           r.location_label, r.name AS router_name
    FROM guest_sessions gs
    LEFT JOIN routers r ON r.id = gs.router_id
    WHERE gs.phone_hash = ${phoneHash}
    ORDER BY gs.created_at DESC
    LIMIT 50`) as GuestSessionRow[];
  return rows;
}
