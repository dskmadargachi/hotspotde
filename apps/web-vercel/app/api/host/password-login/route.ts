import { z } from "zod";
import { getSql, jsonError } from "@/lib/server";
import { ensurePlatformSchema } from "@/lib/platform";
import { hostSessionConfigured, signHostSession } from "@/lib/host-session";
import { clientIp, rateLimited, verifyPassword } from "@/lib/password";
import { supabaseSignInPassword } from "@/lib/supabase-auth";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

const Body = z.object({
  identifier: z.string().trim().min(5).max(120),
  password: z.string().min(1).max(200),
});

/** Host login is password-only: email OR mobile number + password.
 *  No OTP at login. Mobile-signup accounts verify against the scrypt
 *  hash in hosts.password_hash; email-signup accounts verify against
 *  Supabase Auth behind the scenes (their email is never returned when
 *  they logged in by number). Success issues the host session token. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid request", 422, "invalid_request");
  const { identifier, password } = parsed.data;
  if (rateLimited(`login:${clientIp(req)}:${identifier.toLowerCase()}`, 10, 10 * 60_000))
    return jsonError("Too many tries. Wait a few minutes.", 429, "rate_limited");
  if (!hostSessionConfigured())
    return jsonError("Host login is not set up yet", 503, "mobile_login_not_configured");
  const sql = getSql();
  if (!sql) return jsonError("Database is not set up yet", 503, "db_not_configured");

  const phoneDigits = identifier.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  const isPhone = /^[6-9]\d{9}$/.test(phoneDigits);
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
  if (!isPhone && !isEmail) return jsonError("Enter a valid email or mobile number", 422, "invalid_identifier");

  try {
    await ensurePlatformSchema(sql);
    const rows = isPhone
      ? await sql`SELECT id, full_name, email, phone_e164, password_hash, account_status FROM hosts WHERE phone_e164 = ${`+91${phoneDigits}`} LIMIT 1`
      : await sql`SELECT id, full_name, email, phone_e164, password_hash, account_status FROM hosts WHERE lower(email) = ${identifier.toLowerCase()} LIMIT 1`;
    const host = rows[0] as Record<string, unknown> | undefined;

    const issue = (h: Record<string, unknown>) => {
      const token = signHostSession({
        hostId: String(h.id),
        phone: String(h.phone_e164 ?? "").replace(/^\+91/, ""),
        name: String(h.full_name ?? ""),
      });
      if (!token) return jsonError("Host login is not set up yet", 503, "mobile_login_not_configured");
      return Response.json({
        ok: true, hostToken: token, hostName: String(h.full_name ?? ""),
        phone: String(h.phone_e164 ?? "").replace(/^\+91/, ""),
        accountStatus: String(h.account_status ?? "approved"),
      });
    };

    if (host?.password_hash) {
      if (!verifyPassword(password, String(host.password_hash)))
        return jsonError("Email/mobile or password is wrong.", 401, "invalid_credentials");
      return issue(host);
    }

    // Email-account host (password lives in Supabase) or no hosts row yet
    // (email confirmed but profile not finished).
    const email = host?.email ? String(host.email) : isEmail ? identifier.toLowerCase() : null;
    if (!email)
      return jsonError(host
        ? "This account has no password yet. Use Forgot password, or contact support."
        : "No host account found. Create an account first.",
        host ? 401 : 404, host ? "no_password_set" : "account_not_found");
    const auth = await supabaseSignInPassword(email, password);
    if (!auth.ok) {
      if (auth.code === "email_not_confirmed")
        return jsonError("Email not confirmed yet. Open the confirmation link in your inbox (check spam).", 401, "email_not_confirmed");
      if (auth.code === "rate_limited")
        return jsonError("Too many tries. Wait a few minutes.", 429, "rate_limited");
      return jsonError("Email/mobile or password is wrong.", 401, "invalid_credentials");
    }
    if (host) return issue(host);
    // Confirmed Supabase user without a hosts row: hand the session to the
    // client so it can finish the profile (name + mobile).
    return Response.json({
      ok: true, needsProfile: true,
      supabase: { accessToken: auth.accessToken, refreshToken: auth.refreshToken },
    });
  } catch (e) {
    console.error("host password login", e);
    return jsonError("Could not sign you in. Please try again.", 500, "login_failed");
  }
}
