import { z } from "zod";
import { getSql, jsonError } from "@/lib/server";
import { ensurePlatformSchema, readPlatformConfig } from "@/lib/platform";
import { hashPassword } from "@/lib/password";
import {
  hostSessionConfigured, phoneProofConfigured, signHostSession, verifyPhoneProof,
} from "@/lib/host-session";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

const Body = z.object({
  phoneToken: z.string().min(10).max(2000),
  mode: z.enum(["login", "signup"]),
  fullName: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email().max(120).optional().or(z.literal("")),
  password: z.string().min(8).max(200).optional(),
});

/** Mobile-OTP host signup/login. The client first verifies the WhatsApp
 *  OTP with the Worker (POST /api/host/otp/verify) and sends the signed
 *  phone-proof token here; we never see the OTP itself. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid request", 422, "invalid_request");
  if (!phoneProofConfigured() || !hostSessionConfigured())
    return jsonError("Mobile host login is not set up yet", 503, "mobile_login_not_configured");
  const phone = verifyPhoneProof(parsed.data.phoneToken);
  if (!phone) return jsonError("OTP verification expired. Please try again.", 401, "phone_proof_invalid");
  const sql = getSql();
  if (!sql) return jsonError("Database is not set up yet", 503, "db_not_configured");
  const phoneE164 = `+91${phone}`;
  try {
    await ensurePlatformSchema(sql);
    const existing = await sql`SELECT id, full_name, email, account_status FROM hosts WHERE phone_e164 = ${phoneE164} LIMIT 1`;
    let host = existing[0] as Record<string, unknown> | undefined;
    let created = false;
    // Login is password-only (POST /api/host/password-login). This OTP
    // endpoint is sign-up confirmation only.
    if (parsed.data.mode === "login")
      return jsonError("Log in with your password.", 410, "otp_login_disabled");
    if (host)
      return jsonError("You already have an account with this number. Log in with your password.", 409, "account_exists");
    if (!host) {
      if (!parsed.data.fullName)
        return jsonError("Please enter your name", 422, "name_required");
      if (!parsed.data.password)
        return jsonError("Create a password (at least 8 characters).", 422, "password_required");
      const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;
      if (email) {
        const clash = await sql`SELECT id FROM hosts WHERE lower(email) = ${email} LIMIT 1`;
        if (clash.length)
          return jsonError("You already have an account with this email. Log in with your password.", 409, "account_exists");
      }
      const cfg = await readPlatformConfig(sql);
      const rows = await sql`INSERT INTO hosts (full_name, phone_e164, email, revenue_share_pct, password_hash)
        VALUES (${parsed.data.fullName}, ${phoneE164}, ${email}, ${cfg.settings.defaultSharePct}, ${hashPassword(parsed.data.password)})
        RETURNING id, full_name, email, account_status`;
      host = rows[0] as Record<string, unknown>;
      created = true;
    }
    const token = signHostSession({
      hostId: String(host.id), phone, name: String(host.full_name ?? ""),
    });
    if (!token) return jsonError("Mobile host login is not set up yet", 503, "mobile_login_not_configured");
    return Response.json({
      ok: true, created, hostToken: token,
      hostName: String(host.full_name ?? ""), phone,
      accountStatus: String(host.account_status ?? "approved"),
    });
  } catch (e) {
    console.error("mobile host auth", e);
    return jsonError("Could not sign you in. Please try again.", 500, "mobile_auth_failed");
  }
}
