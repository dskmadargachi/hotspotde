-- Admin/host powers: versioned platform config (DNS filtering + global
-- settings, auto-applied by routers via GET /api/router/config check-in),
-- router command queue, admin audit log, blocked guests, host suspension.
-- Applied automatically on first use by portal + worker; this file is the
-- canonical record.

CREATE TABLE IF NOT EXISTS platform_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL DEFAULT 1,
  dns JSONB NOT NULL DEFAULT '{}'::jsonb,       -- {malware,adult,gambling,social,customBlock[],allow[]}
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,  -- {defaultSharePct,defaultSpeedMbps,trialMinutes,maintenance,announcement}
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO platform_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS router_commands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  router_id UUID NOT NULL REFERENCES routers(id) ON DELETE CASCADE,
  command TEXT NOT NULL CHECK (command IN ('restart','config_refresh')),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','delivered','done','failed')),
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  delivered_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS admin_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_email TEXT NOT NULL, action TEXT NOT NULL, target TEXT,
  detail JSONB, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS blocked_guests (
  phone_hash TEXT PRIMARY KEY, reason TEXT, blocked_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE hosts ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE hosts ADD COLUMN IF NOT EXISTS max_guests INTEGER NOT NULL DEFAULT 20;
ALTER TABLE routers ADD COLUMN IF NOT EXISTS config_version INTEGER;
ALTER TABLE routers ADD COLUMN IF NOT EXISTS config_applied_at TIMESTAMPTZ;
ALTER TABLE guest_sessions ADD COLUMN IF NOT EXISTS abuse_flagged BOOLEAN NOT NULL DEFAULT FALSE;
