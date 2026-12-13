import { z } from "zod";
import { getSql, verifySupabaseUser, supabaseConfigured, jsonError } from "@/lib/server";
import { ensurePlatformSchema } from "@/lib/platform";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
const Body = z.object({
  sharingOn: z.boolean(), speedLimitMbps: z.number().int().min(1).max(30),
  openTime: z.string().regex(/^\d{2}:\d{2}$/), closeTime: z.string().regex(/^\d{2}:\d{2}$/),
  maxGuests: z.number().int().min(1).max(200).optional(),
  upiId: z.string().trim().max(64).regex(/^[\w.\-]{2,}@[a-zA-Z]{2,}$/).optional().or(z.literal("")),
});
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid settings", 422);
  const sql = getSql();
  if (!sql || !supabaseConfigured()) return Response.json({ ok: true, demo: true, settings: parsed.data });
  const user = await verifySupabaseUser(req);
  if (!user) return jsonError("Unauthorized", 401);
  const { sharingOn, speedLimitMbps, openTime, closeTime, maxGuests, upiId } = parsed.data;
  try {
    await ensurePlatformSchema(sql);
    const rows = await sql`UPDATE hosts SET sharing_enabled=${sharingOn},
      speed_limit_kbps=${speedLimitMbps * 1024},
      operating_hours = COALESCE(operating_hours, '{}'::jsonb) || ${JSON.stringify({ start: openTime, end: closeTime })}::jsonb,
      max_guests = COALESCE(${maxGuests ?? null}, max_guests),
      upi_id = CASE WHEN ${upiId === undefined} THEN upi_id ELSE ${upiId || null} END,
      updated_at=now()
      WHERE supabase_user_id=${user.id} OR email=${user.email} RETURNING id`;
    if (!rows.length) return jsonError("Host profile not found", 404);
    return Response.json({ ok: true, settings: parsed.data });
  } catch (e) { console.error("host settings", e); return jsonError("Could not save settings", 500); }
}
