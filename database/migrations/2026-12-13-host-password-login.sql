-- Host login is password-only (email or mobile + password).
-- Mobile-signup accounts store a scrypt password hash here;
-- email-signup accounts keep their password in Supabase Auth.
ALTER TABLE hosts ADD COLUMN IF NOT EXISTS password_hash TEXT;
