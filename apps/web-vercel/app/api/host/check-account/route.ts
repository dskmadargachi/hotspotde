import { z } from "zod";
import { getSql, jsonError } from "@/lib/server";
import { ensurePlatformSchema } from "@/lib/platform";
import { clientIp, rateLimited } from "@/lib/password";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

const Body = z.object({
  phone: z.string().trim().regex(/^[6-9]\d{9}$/).optional(),
  email: z.string().trim().email().max(120).optional(),
}).refine((b) => b.phone || b.email);

/** Sign-up pre-check: does a host account already exist for this mobile
 *  number / email? The owner explicitly wants the "already have an
 *  account" message in the sign-up flow; rate-limited to slow probing. */
export async function POST(req: Request) {
  if (rateLimited(`check:${clientIp(req)}`, 30, 10 * 60_000))
    return jsonError("Too many tries. Wait a bit.", 429, "rate_limited");
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid request", 422, "invalid_request");
  const sql = getSql();
  if (!sql) return Response.json({ ok: true, exists: false });
  try {
    await ensurePlatformSchema(sql);
    if (parsed.data.phone) {
      const rows = await sql`SELECT id FROM hosts WHERE phone_e164 = ${`+91${parsed.data.phone}`} LIMIT 1`;
      if (rows.length) return Response.json({ ok: true, exists: true, by: "phone" });
    }
    if (parsed.data.email) {
      const rows = await sql`SELECT id FROM hosts WHERE lower(email) = ${parsed.data.email.toLowerCase()} LIMIT 1`;
      if (rows.length) return Response.json({ ok: true, exists: true, by: "email" });
    }
    return Response.json({ ok: true, exists: false });
  } catch (e) {
    console.error("check host account", e);
    return Response.json({ ok: true, exists: false });
  }
}
