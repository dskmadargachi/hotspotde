-- Hotspot De — Neon (Serverless PostgreSQL) schema
-- Run: psql "$DATABASE_URL" -f database/neon-schema.sql
-- Contains: hosts, routers, otp_codes, guest_sessions, payments, payouts.
-- Privacy: guest phone numbers are stored hashed (phone_hash) wherever possible.
-- phone_e164 is kept only where operationally required (OTP delivery audit /
-- PM-WANI compliance) and should be encrypted at rest / access-restricted.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------- hosts
CREATE TABLE IF NOT EXISTS hosts (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supabase_user_id  UUID UNIQUE,               -- Supabase Auth user id
  full_name         TEXT NOT NULL,
  phone_e164        TEXT NOT NULL UNIQUE,      -- +91XXXXXXXXXX
  email             TEXT UNIQUE,
  upi_id            TEXT,                      -- payout destination, e.g. name@okhdfcbank
  revenue_share_pct NUMERIC(5,2) NOT NULL DEFAULT 50.00 CHECK (revenue_share_pct BETWEEN 0 AND 100),
  sharing_enabled   BOOLEAN NOT NULL DEFAULT TRUE,
  speed_limit_kbps  INTEGER NOT NULL DEFAULT 30720 CHECK (speed_limit_kbps > 0),
  operating_hours   JSONB NOT NULL DEFAULT '{"start":"06:00","end":"23:00","days":[0,1,2,3,4,5,6]}'::jsonb,
  kyc_status        TEXT NOT NULL DEFAULT 'pending' CHECK (kyc_status IN ('pending','verified','rejected')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- routers
CREATE TABLE IF NOT EXISTS routers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id         UUID NOT NULL REFERENCES hosts(id) ON DELETE CASCADE,
  gateway_id      TEXT NOT NULL UNIQUE,        -- openNDS gatewayname / MAC-derived id
  name            TEXT NOT NULL DEFAULT 'My Hotspot',
  ssid            TEXT,
  location_label  TEXT,                        -- e.g. "Sharma General Store, MG Road"
  status          TEXT NOT NULL DEFAULT 'offline' CHECK (status IN ('online','offline')),
  last_seen_at    TIMESTAMPTZ,
  firmware        TEXT,                        -- OpenWrt version string
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_routers_host ON routers(host_id);

-- ---------------------------------------------------------------- otp_codes
-- OTPs are NEVER stored in plaintext: code_hash = sha256(code || ':' || pepper || ':' || phone)
CREATE TABLE IF NOT EXISTS otp_codes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164   TEXT NOT NULL,
  code_hash    TEXT NOT NULL,
  session_id   TEXT,                           -- captive-portal session uuid (KV key suffix)
  attempts     INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at   TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '5 minutes'),
  used_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_otp_phone_created ON otp_codes(phone_e164, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_otp_expiry ON otp_codes(expires_at) WHERE used_at IS NULL;

-- ---------------------------------------------------------------- guest_sessions
CREATE TABLE IF NOT EXISTS guest_sessions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  portal_session_id TEXT UNIQUE,               -- uuid issued by /nds/auth, stored in KV
  host_id          UUID REFERENCES hosts(id) ON DELETE SET NULL,
  router_id        UUID REFERENCES routers(id) ON DELETE SET NULL,
  gateway_id       TEXT,
  phone_hash       TEXT NOT NULL,              -- sha256(phone || pepper); anonymised id shown to hosts
  client_mac_hash  TEXT,                       -- sha256(mac || pepper), never raw MAC in host UI
  rhid             TEXT,
  payment_ref      TEXT,                       -- UPI/Razorpay reference for paid packs                       -- sha256(hid + faskey) sent to openNDS authmon
  pack_id          TEXT NOT NULL CHECK (pack_id IN ('trial10','gb1','gb2','gb3','gb10','free15','hour5','day10')),
  amount_paise     INTEGER NOT NULL DEFAULT 0 CHECK (amount_paise >= 0),
  host_share_paise INTEGER NOT NULL DEFAULT 0 CHECK (host_share_paise >= 0),
  status           TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending','approved','active','expired','revoked')),
  started_at       TIMESTAMPTZ,
  expires_at       TIMESTAMPTZ,
  data_limit_bytes BIGINT,                        -- pack data quota (NULL = trial, no data cap)
  speed_kbps       INTEGER,                       -- pack speed cap (30720 = 30 Mbps)
  bytes_up         BIGINT NOT NULL DEFAULT 0,
  bytes_down       BIGINT NOT NULL DEFAULT 0,
  log_r2_key       TEXT,                       -- PM-WANI compliance log object in R2
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_guest_sessions_host_created ON guest_sessions(host_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_guest_sessions_status_expiry ON guest_sessions(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_guest_sessions_phone_hash ON guest_sessions(phone_hash, created_at DESC);

-- ---------------------------------------------------------------- payments (UPI ledger)
CREATE TABLE IF NOT EXISTS payments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_session_id  UUID REFERENCES guest_sessions(id) ON DELETE SET NULL,
  provider          TEXT NOT NULL DEFAULT 'mock' CHECK (provider IN ('mock','razorpay','upi_intent')),
  provider_order_id TEXT,
  provider_payment_id TEXT UNIQUE,
  amount_paise      INTEGER NOT NULL CHECK (amount_paise >= 0),
  currency          TEXT NOT NULL DEFAULT 'INR',
  status            TEXT NOT NULL DEFAULT 'created'
                    CHECK (status IN ('created','authorized','captured','failed','refunded')),
  raw_webhook       JSONB,                     -- last verified webhook payload (no secrets)
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payments_session ON payments(guest_session_id);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(provider_order_id);

-- ---------------------------------------------------------------- payouts
CREATE TABLE IF NOT EXISTS payouts (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id       UUID NOT NULL REFERENCES hosts(id) ON DELETE CASCADE,
  period_start  DATE NOT NULL,
  period_end    DATE NOT NULL,
  gross_paise   INTEGER NOT NULL DEFAULT 0,
  host_share_paise INTEGER NOT NULL DEFAULT 0,
  upi_id        TEXT,
  upi_ref       TEXT,                          -- UTR / bank reference once paid
  status        TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','processing','paid','failed')),
  receipt_email_sent_at TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (host_id, period_start, period_end)
);
CREATE INDEX IF NOT EXISTS idx_payouts_host ON payouts(host_id, period_start DESC);

-- ---------------------------------------------------------------- helpers
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['hosts','routers','guest_sessions','payments','payouts'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_updated ON %I', t, t);
    EXECUTE format('CREATE TRIGGER trg_%s_updated BEFORE UPDATE ON %I
                    FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
  END LOOP;
END $$;

-- Host earnings view (50% default share is materialised per session at approval time)
CREATE OR REPLACE VIEW host_earnings_daily AS
SELECT host_id,
       date_trunc('day', created_at)::date AS day,
       COUNT(*)                             AS sessions,
       COALESCE(SUM(amount_paise),0)        AS gross_paise,
       COALESCE(SUM(host_share_paise),0)    AS host_share_paise
FROM guest_sessions
WHERE status IN ('approved','active','expired') AND host_id IS NOT NULL
GROUP BY host_id, date_trunc('day', created_at)::date;

-- Housekeeping (run from a scheduled job / pg_cron if available):
--   DELETE FROM otp_codes WHERE expires_at < now() - INTERVAL '1 day';
--   UPDATE guest_sessions SET status='expired'
--    WHERE status IN ('approved','active') AND expires_at < now();
