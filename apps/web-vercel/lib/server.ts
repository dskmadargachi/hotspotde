import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { createClient } from "@supabase/supabase-js";
let _sql: NeonQueryFunction<false, false> | null = null;
export function getSql() {
  if (!process.env.DATABASE_URL) return null;
  if (!_sql) _sql = neon(process.env.DATABASE_URL);
  return _sql;
}
/** Verify a Supabase JWT (Authorization: Bearer …). Returns user or null.
 *  If Supabase is unconfigured, returns null and callers decide (demo vs 401).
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
