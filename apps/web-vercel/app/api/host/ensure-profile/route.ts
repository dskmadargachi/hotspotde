import { z } from "zod";
import { getSql, verifySupabaseUser, jsonError } from "@/lib/server";
import { ensurePlatformSchema, readPlatformConfig } from "@/lib/platform";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

const Body = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/).optional(),
});

/** After an email login (password or email OTP), make sure a Neon hosts
 *  row exists for this Supabase user. Existing rows are linked by
 *  supabase_user_id. A new row needs name + mobile number because
 *  hosts.phone_e164 is NOT NULL UNIQUE — the UI asks for them when this
 *  returns code "profile_incomplete". */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid request", 422, "invalid_request");
  const user = await verifySupabaseUser(req);
  if (!user) return jsonError("Unauthorized", 401, "unauthorized");
  const sql = getSql();
  if (!sql) return jsonError("Database is not set up yet", 503, "db_not_configured");
  const email = (user.email ?? "").toLowerCase();
  try {
    await ensurePlatformSchema(sql);
    const existing = await sql`SELECT id, full_name, phone_e164, supabase_user_id FROM hosts
      WHERE supabase_user_id::text = ${user.id} OR (email IS NOT NULL AND lower(email) = ${email}) LIMIT 1`;
    if (existing.length) {
      const host = existing[0] as Record<string, unknown>;
      if (!host.supabase_user_id)
        await sql`UPDATE hosts SET supabase_user_id = ${user.id}, updated_at = now() WHERE id = ${host.id}`;
      return Response.json({ ok: true, exists: true, hostName: String(host.full_name ?? "") });
    }
    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const fullName = parsed.data.fullName
      || (typeof meta.full_name === "string" && meta.full_name.trim().length >= 2 ? meta.full_name.trim() : undefined);
    const phone = parsed.data.phone
      || (typeof meta.phone === "string" && /^[6-9]\d{9}$/.test(meta.phone) ? meta.phone : undefined);
    if (!fullName || !phone)
      return jsonError("Add your name and mobile number to finish creating your host account.", 422, "profile_incomplete");
    const phoneE164 = `+91${phone}`;
    const clash = await sql`SELECT id FROM hosts WHERE phone_e164 = ${phoneE164} LIMIT 1`;
    if (clash.length)
      return jsonError("You already have an account with this number. Log in with your password.", 409, "account_exists");
    const cfg = await readPlatformConfig(sql);
    const rows = await sql`INSERT INTO hosts (supabase_user_id, full_name, phone_e164, email, revenue_share_pct)
      VALUES (${user.id}, ${fullName}, ${phoneE164}, ${email || null}, ${cfg.settings.defaultSharePct})
      RETURNING id, full_name`;
    return Response.json({ ok: true, exists: false, created: true, hostName: String((rows[0] as Record<string, unknown>).full_name ?? "") });
  } catch (e) {
    console.error("ensure host profile", e);
    return jsonError("Could not create your host profile. Please try again.", 500, "profile_failed");
  }
}
