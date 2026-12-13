import type { getSql } from "@/lib/server";

export type Sql = NonNullable<ReturnType<typeof getSql>>;

export type DnsConfig = {
  malware: boolean; adult: boolean; gambling: boolean; social: boolean;
  customBlock: string[]; allow: string[];
};
export type GlobalSettings = {
  defaultSharePct: number; defaultSpeedMbps: number; trialMinutes: number;
  maintenance: boolean; announcement: string;
};
export const DEFAULT_DNS: DnsConfig = {
  malware: true, adult: true, gambling: true, social: false, customBlock: [], allow: [],
};
export type PackPrice = { id: string; priceInr: number; dataGb: number | null; validityMinutes: number };
export const DEFAULT_PACKS: PackPrice[] = [
  { id: "trial10", priceInr: 0, dataGb: null, validityMinutes: 5 },
  { id: "gb1", priceInr: 5, dataGb: 1, validityMinutes: 1440 },
  { id: "gb2", priceInr: 10, dataGb: 2, validityMinutes: 1440 },
  { id: "gb3", priceInr: 15, dataGb: 3, validityMinutes: 1440 },
  { id: "gb10", priceInr: 45, dataGb: 10, validityMinutes: 10080 },
];
export const DEFAULT_SETTINGS: GlobalSettings = {
  defaultSharePct: 50, defaultSpeedMbps: 30, trialMinutes: 5,
  maintenance: false, announcement: "",
};

let ready: Promise<void> | null = null;
/** Platform tables/columns, created on first use (mirrors
 *  database/migrations/2026-12-13-admin-host-powers.sql). */
export function ensurePlatformSchema(sql: Sql): Promise<void> {
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS platform_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      version INTEGER NOT NULL DEFAULT 1,
      dns JSONB NOT NULL DEFAULT '{}'::jsonb,
      settings JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_by TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
    await sql`INSERT INTO platform_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING`;
    await sql`CREATE TABLE IF NOT EXISTS router_commands (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      router_id UUID NOT NULL REFERENCES routers(id) ON DELETE CASCADE,
      command TEXT NOT NULL CHECK (command IN ('restart','config_refresh')),
      status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','delivered','done','failed')),
      created_by TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), delivered_at TIMESTAMPTZ)`;
    await sql`CREATE TABLE IF NOT EXISTS admin_audit (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      admin_email TEXT NOT NULL, action TEXT NOT NULL, target TEXT,
      detail JSONB, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
    await sql`CREATE TABLE IF NOT EXISTS blocked_guests (
      phone_hash TEXT PRIMARY KEY, reason TEXT, blocked_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
    await sql`ALTER TABLE platform_config ADD COLUMN IF NOT EXISTS packs JSONB NOT NULL DEFAULT '[]'::jsonb`;
    await sql`ALTER TABLE hosts ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'approved'`;
    await sql`ALTER TABLE hosts ADD COLUMN IF NOT EXISTS max_guests INTEGER NOT NULL DEFAULT 20`;
    await sql`ALTER TABLE hosts ADD COLUMN IF NOT EXISTS password_hash TEXT`;
    await sql`ALTER TABLE routers ADD COLUMN IF NOT EXISTS config_version INTEGER`;
    await sql`ALTER TABLE routers ADD COLUMN IF NOT EXISTS config_applied_at TIMESTAMPTZ`;
    await sql`ALTER TABLE guest_sessions ADD COLUMN IF NOT EXISTS abuse_flagged BOOLEAN NOT NULL DEFAULT FALSE`;
    await sql`
      DO $$
      DECLARE c record;
      BEGIN
        FOR c IN SELECT conname FROM pg_constraint
          WHERE conrelid = 'guest_sessions'::regclass AND contype = 'c'
            AND pg_get_constraintdef(oid) LIKE '%status%'
            AND pg_get_constraintdef(oid) NOT LIKE '%pack_id%'
        LOOP
          EXECUTE format('ALTER TABLE guest_sessions DROP CONSTRAINT %I', c.conname);
        END LOOP;
        ALTER TABLE guest_sessions ADD CONSTRAINT guest_sessions_status_check
          CHECK (status IN ('pending','approved','active','expired','revoked','terminated'));
      END $$`;
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

export async function readPlatformConfig(sql: Sql) {
  await ensurePlatformSchema(sql);
  const rows = await sql`SELECT version, dns, settings, packs, updated_by, updated_at FROM platform_config WHERE id = 1`;
  const r = (rows[0] ?? {}) as Record<string, unknown>;
  return {
    version: Number(r.version ?? 1),
    dns: { ...DEFAULT_DNS, ...((r.dns ?? {}) as Partial<DnsConfig>) },
    settings: { ...DEFAULT_SETTINGS, ...((r.settings ?? {}) as Partial<GlobalSettings>) },
    packs: Array.isArray(r.packs) && (r.packs as unknown[]).length
      ? (r.packs as PackPrice[]) : DEFAULT_PACKS,
    updatedBy: r.updated_by ? String(r.updated_by) : null,
    updatedAt: r.updated_at ? new Date(r.updated_at as string).toISOString() : null,
  };
}

export async function audit(sql: Sql, email: string, action: string, target?: string, detail?: unknown) {
  try {
    await sql`INSERT INTO admin_audit (admin_email, action, target, detail)
      VALUES (${email}, ${action}, ${target ?? null}, ${detail ? JSON.stringify(detail) : null}::jsonb)`;
  } catch (e) { console.error("audit", e); }
}
