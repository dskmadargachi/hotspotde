import { z } from "zod";
import { getSql, jsonError } from "@/lib/server";
import { ensurePlatformSchema, readPlatformConfig } from "@/lib/platform";
import {
  hostSessionConfigured, phoneProofConfigured, signHostSession, verifyPhoneProof,
} from "@/lib/host-session";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

const Body = z.object({
  phoneToken: z.string().min(10).max(2000),
  mode: z.enum(["login", "signup"]),
  fullName: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email().max(120).optional().or(z.literal("")),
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
    if (!host) {
      if (parsed.data.mode === "login")
        return jsonError("No host account with this number. Create an account first.", 404, "host_not_found");
      if (!parsed.data.fullName)
        return jsonError("Please enter your name", 422, "name_required");
      const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;
      if (email) {
        const clash = await sql`SELECT id FROM hosts WHERE lower(email) = ${email} LIMIT 1`;
        if (clash.length)
          return jsonError("This email is already used by another host account. Log in with email instead.", 409, "email_in_use");
      }
      const cfg = await readPlatformConfig(sql);
      const rows = await sql`INSERT INTO hosts (full_name, phone_e164, email, revenue_share_pct)
        VALUES (${parsed.data.fullName}, ${phoneE164}, ${email}, ${cfg.settings.defaultSharePct})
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
