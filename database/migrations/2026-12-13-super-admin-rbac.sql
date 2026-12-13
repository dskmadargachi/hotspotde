-- Super admin RBAC: roles, profiles, pack price config.
CREATE TABLE IF NOT EXISTS admin_users (
  email TEXT PRIMARY KEY,
  name TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'support' CHECK (role IN ('super_admin','admin','support')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ);
-- Seed owner as super_admin (app also seeds ADMIN_EMAILS on first use).
INSERT INTO admin_users (email, role, created_by)
VALUES ('osm.rajesh@gmail.com', 'super_admin', 'seed')
ON CONFLICT (email) DO NOTHING;
ALTER TABLE platform_config ADD COLUMN IF NOT EXISTS packs JSONB NOT NULL DEFAULT '[]'::jsonb;
