-- Hotspot De: data-based packs + 50% host share (2026-12-13)
-- Packs: trial10 (free, 10 min), gb1 ₹5/1GB, gb2 ₹10/2GB, gb3 ₹15/3GB
-- (24 h validity), gb10 ₹45/10GB (7 days, 10% off ₹50). All 30 Mbps.
-- The edge worker applies the guest_sessions parts automatically on first
-- use (ensurePackSchema in apps/edge-worker/src/db.ts); this file is the
-- record + the host-row updates, which need a one-time manual/admin run.

ALTER TABLE guest_sessions ADD COLUMN IF NOT EXISTS data_limit_bytes BIGINT;
ALTER TABLE guest_sessions ADD COLUMN IF NOT EXISTS speed_kbps INTEGER;

DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
    WHERE conrelid = 'guest_sessions'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%pack_id%'
  LOOP
    EXECUTE format('ALTER TABLE guest_sessions DROP CONSTRAINT %I', c.conname);
  END LOOP;
  -- Legacy ids kept so historical session rows stay valid.
  ALTER TABLE guest_sessions ADD CONSTRAINT guest_sessions_pack_id_check
    CHECK (pack_id IN ('trial10','gb1','gb2','gb3','gb10','free15','hour5','day10'));
END $$;

-- New hosts default to 50% share and 30 Mbps guest speed.
ALTER TABLE hosts ALTER COLUMN revenue_share_pct SET DEFAULT 50.00;
ALTER TABLE hosts ALTER COLUMN speed_limit_kbps SET DEFAULT 30720;

-- Existing hosts: move to the new 50% share / 30 Mbps.
-- (Or set per host in the /admin panel instead.)
UPDATE hosts SET revenue_share_pct = 50.00 WHERE revenue_share_pct = 30.00;
UPDATE hosts SET speed_limit_kbps = 30720 WHERE speed_limit_kbps = 5120;
