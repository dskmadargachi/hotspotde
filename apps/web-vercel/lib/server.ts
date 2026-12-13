import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { createClient } from "@supabase/supabase-js";
let _sql: NeonQueryFunction<false, false> | null = null;
export function getSql() {
  if (!process.env.DATABASE_URL) return null;
  if (!_sql) _sql = neon(process.env.DATABASE_URL);
  return _sql;
}
/** Verify a Supabase JWT (Authorization: Bearer …). Returns user or null.
 *  If Supabase is unconfigured, returns null and callers decide (fallback vs 401).
 *  The anon key is tried first: it is the same key the browser logged in
 *  with, so it is known-good, whereas a stale/placeholder
 *  SUPABASE_SERVICE_ROLE_KEY in the environment must not break auth. The
 *  service-role key is only a fallback. */
export async function verifySupabaseUser(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const keys = [process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, process.env.SUPABASE_SERVICE_ROLE_KEY]
    .filter((k): k is string => Boolean(k));
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!url || keys.length === 0 || !token) return null;
  for (const key of [...new Set(keys)]) {
    const supabase = createClient(url, key, { auth: { persistSession: false } });
    const { data, error } = await supabase.auth.getUser(token);
    if (!error && data.user) return data.user;
    if (error) console.error("verifySupabaseUser failed", error.status, error.message);
  }
  return null;
}
export const supabaseConfigured = () => Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY));
export function jsonError(message: string, status = 400, code?: string) {
  return Response.json({ error: message, ...(code ? { code } : {}) }, { status });
}

import { verifyHostSession } from "./host-session";
/** Resolve the signed-in host row for a request, from EITHER a Supabase
 *  JWT (email/password or email-OTP login) OR a mobile-OTP host session
 *  token (x-host-token). Returns the hosts row or null. A host only ever
 *  resolves to their own row. */
export async function resolveHost(req: Request) {
  const sql = getSql();
  if (!sql) return null;
  const user = await verifySupabaseUser(req);
  if (user) {
    // Match by Supabase id first; email only for rows not linked to a
    // different account. If no row matches, fall through to the
    // x-host-token instead of shadowing it.
    const rows = await sql`SELECT * FROM hosts
      WHERE supabase_user_id::text = ${user.id}
         OR (supabase_user_id IS NULL AND lower(email) = lower(${user.email ?? ""}))
      ORDER BY (supabase_user_id::text = ${user.id}) DESC LIMIT 1`;
    if (rows.length) return rows[0] as Record<string, unknown>;
  }
  const session = verifyHostSession(req);
  if (session) {
    const rows = await sql`SELECT * FROM hosts WHERE id::text = ${session.hostId} LIMIT 1`;
    if (rows.length) return rows[0] as Record<string, unknown>;
  }
  return null;
}
/** True when the request carries any host credential (even if the host
 *  row lookup then fails) — used to avoid fake fallbacks for signed-in
 *  hosts. */
export async function hasHostCredential(req: Request): Promise<boolean> {
  if (verifyHostSession(req)) return true;
  return Boolean(await verifySupabaseUser(req));
}
