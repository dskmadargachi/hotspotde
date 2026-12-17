-- DRAFT ONLY — not applied. For a new Cloudflare D1 database bound as OTP_DB
-- in apps/edge-worker (wrangler.toml [[d1_databases]] binding = "OTP_DB").
-- Apply later with: wrangler d1 execute hotspotde-otp --file=schema.sql

CREATE TABLE IF NOT EXISTS otp_jobs (
  id            TEXT PRIMARY KEY,          -- UUID, idempotency key end to end
  phone_masked  TEXT NOT NULL,             -- e.g. 91******3210, audit only
  payload_enc   TEXT NOT NULL,             -- base64(iv || AES-GCM ciphertext of {phone, message})
  status        TEXT NOT NULL DEFAULT 'pending',  -- pending|claimed|sent|failed|expired
  error_code    TEXT,                      -- not_on_whatsapp|whatsapp_not_connected|send_failed
  message_id    TEXT,
  device_id     TEXT,                      -- claiming app instance, audit only
  created_at    INTEGER NOT NULL,          -- epoch ms
  expires_at    INTEGER NOT NULL,          -- created_at + 120_000
  lease_until   INTEGER,                   -- claim lease, epoch ms
  acked_at      INTEGER
);
CREATE INDEX IF NOT EXISTS idx_otp_jobs_claim
  ON otp_jobs (status, expires_at, created_at);

CREATE TABLE IF NOT EXISTS wa_device_status (
  device_id       TEXT PRIMARY KEY,
  whatsapp_state  TEXT NOT NULL,           -- open|connecting|disconnected|logged_out
  app_version     TEXT,
  last_seen_at    INTEGER NOT NULL         -- epoch ms, updated on every claim poll
);
