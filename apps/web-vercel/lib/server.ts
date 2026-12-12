import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { createClient } from "@supabase/supabase-js";
let _sql: NeonQueryFunction<false, false> | null = null;
export function getSql() {
  if (!process.env.DATABASE_URL) return null;
  if (!_sql) _sql = neon(process.env.DATABASE_URL);
  return _sql;
}
/** Verify a Supabase JWT (Authorization: Bearer …). Returns user or null.
 *  If Supabase is unconfigured, returns null and callers decide (demo vs 401). */
export async function verifySupabaseUser(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!url || !key || !token) return null;
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase.auth.getUser(token);
  return error ? null : data.user;
}
export const supabaseConfigured = () => Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY));
export function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}
