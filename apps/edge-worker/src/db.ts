import { neon } from "@neondatabase/serverless";
import { PACKS, type Env, type Pack } from "./types";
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

export async function bumpOtpAttempts(env: Env, phone: string, row: OtpRow): Promise<number> {
  const sql = getSql(env);
  if (!sql) {
    const ttl = Math.max(1, Math.floor((new Date(row.expires_at).getTime() - Date.now()) / 1000));
    await env.SESSIONS.put(`otp:${phone}`, JSON.stringify({ ...row, attempts: row.attempts + 1 }), { expirationTtl: ttl });
    return row.attempts + 1;
  }
  const rows = await sql`UPDATE otp_codes SET attempts = attempts + 1
    WHERE id = ${row.id}::uuid AND used_at IS NULL RETURNING attempts`;
  return rows.length ? Number((rows[0] as { attempts: number }).attempts) : 999;
}

/** Atomically consume an OTP: only the first concurrent caller wins. */
export async function markOtpUsed(env: Env, phone: string, row: OtpRow): Promise<boolean> {
  const sql = getSql(env);
  if (!sql) {
    await env.SESSIONS.delete(`otp:${phone}`);
    return true;
  }
  const rows = await sql`UPDATE otp_codes SET used_at = now()
    WHERE id = ${row.id}::uuid AND used_at IS NULL AND attempts < 5 RETURNING id`;
  return rows.length > 0;
}

/** Free-trial abuse guard: one trial per phone per 24 hours. */
export async function trialUsedRecently(env: Env, phoneHash: string): Promise<boolean> {
  const sql = getSql(env);
  if (!sql) return false;
  const rows = await sql`SELECT 1 FROM guest_sessions
    WHERE phone_hash = ${phoneHash} AND pack_id = 'trial10'
      AND created_at > now() - interval '24 hours' LIMIT 1`;
  return rows.length > 0;
}

let packSchemaReady: Promise<void> | null = null;
/** One-time (per isolate) schema alignment for data packs: quota/speed
 *  columns + pack_id check allowing new ids (legacy ids kept for old rows).
 *  Mirrors database/migrations/2026-12-13-data-packs.sql. */
export function ensurePackSchema(env: Env): Promise<void> {
  const sql = getSql(env);
  if (!sql) return Promise.resolve();
  packSchemaReady ??= (async () => {
    await sql`ALTER TABLE guest_sessions ADD COLUMN IF NOT EXISTS data_limit_bytes BIGINT`;
    await sql`ALTER TABLE guest_sessions ADD COLUMN IF NOT EXISTS speed_kbps INTEGER`;
    await sql`
      DO $$
      DECLARE c record;
      BEGIN
        FOR c IN SELECT conname FROM pg_constraint
          WHERE conrelid = 'guest_sessions'::regclass AND contype = 'c'
            AND pg_get_constraintdef(oid) LIKE '%pack_id%'
        LOOP
          EXECUTE format('ALTER TABLE guest_sessions DROP CONSTRAINT %I', c.conname);
        END LOOP;
        ALTER TABLE guest_sessions ADD CONSTRAINT guest_sessions_pack_id_check
          CHECK (pack_id IN ('trial10','gb1','gb2','gb3','gb10','free15','hour5','day10'));
      END $$`;
  })().catch((err) => { packSchemaReady = null; throw err; });
  return packSchemaReady;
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
  dataLimitBytes: number | null;
  speedKbps: number;
}

/** Returns true if a row was written, false if DB is unconfigured (dev). Throws on DB error. */
export async function insertGuestSession(env: Env, s: GuestSessionInsert): Promise<boolean> {
  const sql = getSql(env);
  if (!sql) return false;
  await ensurePackSchema(env);
  // Attribute the session to a host/router via the openNDS gateway id (if registered).
  const routers = (await sql`
    SELECT r.id::text AS id, r.host_id::text AS host_id, h.revenue_share_pct
    FROM routers r LEFT JOIN hosts h ON h.id = r.host_id
    WHERE r.gateway_id = ${s.gateway} LIMIT 1`
  ) as { id: string; host_id: string; revenue_share_pct: string | number | null }[];
  const amountPaise = Math.round(s.amountInr * 100);
  // Host revenue share: per-host setting, default 50%.
  const sharePct = Number(routers[0]?.revenue_share_pct ?? 50);
  const hostSharePaise = Math.round(amountPaise * (Number.isFinite(sharePct) ? sharePct : 50) / 100);
  const clientMacHash = s.clientMac ? await sha256Hex(s.clientMac.toLowerCase()) : null;
  await sql`
    INSERT INTO guest_sessions
      (portal_session_id, host_id, router_id, gateway_id, phone_hash, client_mac_hash, rhid,
       pack_id, payment_ref, amount_paise, host_share_paise, status, started_at, expires_at,
       data_limit_bytes, speed_kbps)
    VALUES
      (${s.sessionId}, ${routers[0]?.host_id ?? null}::uuid, ${routers[0]?.id ?? null}::uuid,
       ${s.gateway}, ${s.phoneHash}, ${clientMacHash}, ${s.rhid ?? null},
       ${s.packId}, ${s.paymentRef}, ${amountPaise}, ${hostSharePaise}, 'approved',
       now(), ${s.expiresAt.toISOString()}, ${s.dataLimitBytes}, ${s.speedKbps})
    ON CONFLICT (portal_session_id) DO UPDATE
      SET status = 'approved', pack_id = EXCLUDED.pack_id,
          payment_ref = EXCLUDED.payment_ref, expires_at = EXCLUDED.expires_at,
          amount_paise = EXCLUDED.amount_paise, host_share_paise = EXCLUDED.host_share_paise,
          data_limit_bytes = EXCLUDED.data_limit_bytes, speed_kbps = EXCLUDED.speed_kbps`;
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
  data_limit_bytes: string | null;
  speed_kbps: number | null;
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
  await ensurePackSchema(env);
  const rows = (await sql`
    SELECT gs.pack_id, gs.amount_paise, gs.status, gs.started_at, gs.expires_at,
           gs.bytes_up::text AS bytes_up, gs.bytes_down::text AS bytes_down,
           gs.data_limit_bytes::text AS data_limit_bytes, gs.speed_kbps,
           gs.payment_ref, gs.created_at,
           r.location_label, r.name AS router_name
    FROM guest_sessions gs
    LEFT JOIN routers r ON r.id = gs.router_id
    WHERE gs.phone_hash = ${phoneHash}
    ORDER BY gs.created_at DESC
    LIMIT 50`) as GuestSessionRow[];
  return rows;
}

let platformSchemaReady: Promise<void> | null = null;
/** Platform config tables (admin powers). Mirrors lib/platform.ts in the
 *  portal and database/migrations/2026-12-13-admin-host-powers.sql. */
export function ensurePlatformSchema(env: Env): Promise<void> {
  const sql = getSql(env);
  if (!sql) return Promise.resolve();
  platformSchemaReady ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS platform_config (
      id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL DEFAULT 1,
      dns JSONB NOT NULL DEFAULT '{}'::jsonb, settings JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_by TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
    await sql`INSERT INTO platform_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING`;
    await sql`CREATE TABLE IF NOT EXISTS router_commands (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      router_id UUID NOT NULL REFERENCES routers(id) ON DELETE CASCADE,
      command TEXT NOT NULL CHECK (command IN ('restart','config_refresh')),
      status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','delivered','done','failed')),
      created_by TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), delivered_at TIMESTAMPTZ)`;
    await sql`CREATE TABLE IF NOT EXISTS blocked_guests (
      phone_hash TEXT PRIMARY KEY, reason TEXT, blocked_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
    await sql`ALTER TABLE hosts ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'approved'`;
    await sql`ALTER TABLE hosts ADD COLUMN IF NOT EXISTS max_guests INTEGER NOT NULL DEFAULT 20`;
    await sql`ALTER TABLE routers ADD COLUMN IF NOT EXISTS config_version INTEGER`;
    await sql`ALTER TABLE routers ADD COLUMN IF NOT EXISTS config_applied_at TIMESTAMPTZ`;
  })().catch((err) => { platformSchemaReady = null; throw err; });
  return platformSchemaReady;
}

export async function isGuestBlocked(env: Env, phoneHash: string): Promise<boolean> {
  const sql = getSql(env);
  if (!sql) return false;
  await ensurePlatformSchema(env);
  const rows = await sql`SELECT 1 FROM blocked_guests WHERE phone_hash = ${phoneHash} LIMIT 1`;
  return rows.length > 0;
}

/** Router check-in: returns versioned config (DNS filtering + global +
 *  host settings) and any queued commands; records last-seen + the config
 *  version the router reports as applied. This poll/version mechanism is
 *  how admin changes "auto-push" to routers at setup. */
export async function routerConfig(env: Env, gateway: string, appliedVersion: number | null) {
  const sql = getSql(env);
  if (!sql) return null;
  await ensurePlatformSchema(env);
  const cfg = await sql`SELECT version, dns, settings, updated_at FROM platform_config WHERE id = 1`;
  const routers = (await sql`
    SELECT r.id::text AS id, r.name, r.ssid, h.sharing_enabled, h.speed_limit_kbps,
           h.max_guests, h.operating_hours, h.account_status
    FROM routers r LEFT JOIN hosts h ON h.id = r.host_id
    WHERE r.gateway_id = ${gateway} LIMIT 1`) as Record<string, unknown>[];
  const router = routers[0] ?? null;
  let commands: { id: string; command: string }[] = [];
  if (router) {
    await sql`UPDATE routers SET status = 'online', last_seen_at = now(),
      config_version = COALESCE(${appliedVersion}, config_version),
      config_applied_at = CASE WHEN ${appliedVersion} IS NULL THEN config_applied_at ELSE now() END
      WHERE id = ${router.id}::uuid`;
    commands = (await sql`
      UPDATE router_commands SET status = 'delivered', delivered_at = now()
      WHERE router_id = ${router.id}::uuid AND status = 'queued'
      RETURNING id::text AS id, command`) as { id: string; command: string }[];
  }
  const c = (cfg[0] ?? {}) as Record<string, unknown>;
  return {
    version: Number(c.version ?? 1),
    dns: { malware: true, adult: true, gambling: true, social: false, customBlock: [], allow: [],
           ...((c.dns ?? {}) as Record<string, unknown>) },
    settings: { defaultSharePct: 50, defaultSpeedMbps: 30, trialMinutes: 5,
                maintenance: false, announcement: "",
                ...((c.settings ?? {}) as Record<string, unknown>) },
    updatedAt: c.updated_at ?? null,
    router: router ? {
      id: router.id, name: router.name, ssid: router.ssid,
      sharingEnabled: Boolean(router.sharing_enabled) && router.account_status !== "suspended",
      speedLimitKbps: Number(router.speed_limit_kbps ?? 30720),
      maxGuests: Number(router.max_guests ?? 20),
      operatingHours: router.operating_hours ?? null,
    } : null,
    commands,
  };
}

/** Pack catalogue with super-admin edits applied. Admin pack prices are
 *  saved to platform_config.packs by the portal; the worker merges them
 *  over the built-in defaults so catalogue, approval amount, validity
 *  and data quota all follow the admin's edit. Falls back to defaults
 *  if the DB/config is unavailable — never blocks pack sales. */
export async function livePacks(env: Env): Promise<Record<string, Pack>> {
  const sql = getSql(env);
  if (!sql) return PACKS;
  try {
    await ensurePlatformSchema(env);
    await sql`ALTER TABLE platform_config ADD COLUMN IF NOT EXISTS packs JSONB NOT NULL DEFAULT '[]'::jsonb`;
    const rows = await sql`SELECT packs FROM platform_config WHERE id = 1`;
    const saved = (rows[0] as { packs?: unknown } | undefined)?.packs;
    if (!Array.isArray(saved) || saved.length === 0) return PACKS;
    const GB = 1024 * 1024 * 1024;
    const merged: Record<string, Pack> = { ...PACKS };
    for (const raw of saved as Record<string, unknown>[]) {
      const base = typeof raw?.id === "string" ? PACKS[raw.id] : undefined;
      if (!base) continue;
      const price = Number(raw.priceInr);
      const dataGb = raw.dataGb === null ? null : Number(raw.dataGb);
      const validityMin = Number(raw.validityMinutes);
      merged[base.id] = {
        ...base,
        amountInr: Number.isFinite(price) && price >= 0 ? price : base.amountInr,
        dataBytes: dataGb === null ? null
          : Number.isFinite(dataGb) && dataGb > 0 ? Math.round(dataGb * GB) : base.dataBytes,
        timeoutSec: Number.isFinite(validityMin) && validityMin > 0
          ? Math.round(validityMin * 60) : base.timeoutSec,
        uploadQuotaKB: dataGb && Number.isFinite(dataGb) && dataGb > 0
          ? Math.round(dataGb * 1024 * 1024) : base.uploadQuotaKB,
        downloadQuotaKB: dataGb && Number.isFinite(dataGb) && dataGb > 0
          ? Math.round(dataGb * 1024 * 1024) : base.downloadQuotaKB,
      };
    }
    return merged;
  } catch (err) {
    console.error("livePacks fallback", err);
    return PACKS;
  }
}

/** Host state for a gateway, for approve-time enforcement. Null when the
 *  gateway is unregistered or DB is unconfigured. */
export async function hostStateForGateway(env: Env, gateway: string):
  Promise<{ sharingEnabled: boolean; suspended: boolean } | null> {
  const sql = getSql(env);
  if (!sql) return null;
  const rows = (await sql`
    SELECT h.sharing_enabled, h.account_status
    FROM routers r LEFT JOIN hosts h ON h.id = r.host_id
    WHERE r.gateway_id = ${gateway} LIMIT 1`) as Record<string, unknown>[];
  if (!rows.length) return null;
  return { sharingEnabled: rows[0].sharing_enabled !== false,
           suspended: rows[0].account_status === "suspended" };
}
