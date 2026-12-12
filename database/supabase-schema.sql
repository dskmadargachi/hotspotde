-- Hotspot De — Supabase schema (Host/Admin Auth + Realtime router status)
-- Run in Supabase SQL editor. Auth users live in auth.users (managed by Supabase);
-- this file only adds the public.routers mirror used for Realtime presence and RLS.
-- NOTE: Neon remains the system of record for money/sessions; Supabase mirrors
-- router online/offline so the host dashboard can subscribe via Realtime.

CREATE TABLE IF NOT EXISTS public.routers (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  gateway_id     TEXT NOT NULL UNIQUE,
  name           TEXT NOT NULL DEFAULT 'My Hotspot',
  ssid           TEXT,
  status         TEXT NOT NULL DEFAULT 'offline' CHECK (status IN ('online','offline')),
  connected_guests INTEGER NOT NULL DEFAULT 0,
  last_seen_at   TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.routers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hosts read own routers"   ON public.routers;
DROP POLICY IF EXISTS "hosts update own routers" ON public.routers;
CREATE POLICY "hosts read own routers"   ON public.routers
  FOR SELECT USING (auth.uid() = owner_id);
CREATE POLICY "hosts update own routers" ON public.routers
  FOR UPDATE USING (auth.uid() = owner_id) WITH CHECK (auth.uid() = owner_id);
-- Inserts/deletes and status heartbeats are done with the service-role key
-- (Cloudflare Worker / backend), which bypasses RLS. Never expose that key to browsers.

-- Enable Realtime for the dashboard subscription:
ALTER PUBLICATION supabase_realtime ADD TABLE public.routers;
