import { z } from "zod";
import { getSql, jsonError } from "@/lib/server";
import { ensurePlatformSchema } from "@/lib/platform";
import { clientIp, rateLimited } from "@/lib/password";
import { supabaseRecover } from "@/lib/supabase-auth";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

const Body = z.object({ identifier: z.string().trim().min(5).max(120) });

/** Forgot password: identifier may be email or mobile number. The reset
 *  link always goes to the account's email (never revealed to the
 *  caller). Mobile-only accounts without an email get a clear code so
 *  the UI can explain. Response is otherwise generic. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid request", 422, "invalid_request");
  const { identifier } = parsed.data;
  if (rateLimited(`forgot:${clientIp(req)}:${identifier.toLowerCase()}`, 5, 15 * 60_000))
    return jsonError("Too many tries. Wait a few minutes.", 429, "rate_limited");
  const phoneDigits = identifier.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  const isPhone = /^[6-9]\d{9}$/.test(phoneDigits);
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
  if (!isPhone && !isEmail) return jsonError("Enter a valid email or mobile number", 422, "invalid_identifier");

  const origin = new URL(req.url).origin;
  let email: string | null = isEmail ? identifier.toLowerCase() : null;
  let accountFound = false;
  const sql = getSql();
  if (sql) {
    try {
      await ensurePlatformSchema(sql);
      const rows = isPhone
        ? await sql`SELECT email, password_hash FROM hosts WHERE phone_e164 = ${`+91${phoneDigits}`} LIMIT 1`
        : await sql`SELECT email, password_hash FROM hosts WHERE lower(email) = ${identifier.toLowerCase()} LIMIT 1`;
      if (rows.length) {
        accountFound = true;
        // Mobile-signup accounts keep their password hash with us, not in
        // Supabase, so an emailed Supabase reset link cannot change it.
        if ((rows[0] as Record<string, unknown>).password_hash)
          return jsonError("Password reset by email is not available for this account.", 422, "no_email_on_account");
        email = (rows[0] as Record<string, unknown>).email
          ? String((rows[0] as Record<string, unknown>).email) : null;
      }
    } catch (e) { console.error("forgot password lookup", e); }
  }
  if (accountFound && !email)
    return jsonError("No email is linked to this account.", 422, "no_email_on_account");
  if (email) await supabaseRecover(email, `${origin}/host/reset`);
  return Response.json({ ok: true });
}
