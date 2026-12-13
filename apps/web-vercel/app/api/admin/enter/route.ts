import { createClient } from "@supabase/supabase-js";
import { signAdminMode } from "@/lib/admin-mode";
import { getAdminUser } from "@/lib/rbac";
import { getSql, jsonError } from "@/lib/server";
import { audit, ensurePlatformSchema } from "@/lib/platform";
import { rateLimited, clientIp } from "@/lib/password";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

/** Deliberate admin entry: password re-entry + allowlist, every time.
 *  A host sign-in alone never grants admin. Returns a 2-hour admin-mode
 *  token the client keeps in sessionStorage and sends as x-admin-token. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null) as { email?: string; password?: string } | null;
  const email = (body?.email ?? "").trim().toLowerCase();
  const password = body?.password ?? "";
  if (!email || !password || email.length > 254 || password.length > 200) return jsonError("Email and password required", 422, "missing_fields");
  if (rateLimited(`admin-enter:${clientIp(req)}:${email}`, 10, 10 * 60 * 1000))
    return jsonError("Too many attempts, wait a bit", 429, "rate_limited");
  const sql = getSql();
  if (!sql) return jsonError("Database not configured", 500, "db_unconfigured");
  await ensurePlatformSchema(sql);
  const adminUser = await getAdminUser(sql, email);
  if (!adminUser) return jsonError("Admin access only", 403, "forbidden");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return jsonError("Auth not configured", 500, "auth_unconfigured");
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user || (data.user.email ?? "").toLowerCase() !== email) {
    return jsonError("Wrong email or password", 401, "bad_credentials");
  }
  await sql`UPDATE admin_users SET last_login_at = now() WHERE email = ${email}`;
  await audit(sql, email, "admin_enter", email, { role: adminUser.role });
  const issued = signAdminMode(email);
  if (!issued) return jsonError("Admin mode not configured", 500, "admin_unconfigured");
  return Response.json({ email, role: adminUser.role, token: issued.token, expiresAt: issued.expiresAt });
}
