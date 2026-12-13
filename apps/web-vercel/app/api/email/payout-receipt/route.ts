import { createHash, timingSafeEqual } from "node:crypto";
import { Resend } from "resend";
import { z } from "zod";
import { jsonError } from "@/lib/server";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
const Body = z.object({
  to: z.string().email(), hostName: z.string().min(1).max(120), period: z.string().min(1).max(60),
  amountInr: z.number().nonnegative(), upiRef: z.string().max(120).optional(),
  kind: z.enum(["payout","router-offline"]).default("payout"),
});
/** Internal only: callers (cron/edge worker) must send x-email-secret = EMAIL_WEBHOOK_SECRET. */
export async function POST(req: Request) {
  const secret = process.env.EMAIL_WEBHOOK_SECRET;
  const provided = req.headers.get("x-email-secret") ?? "";
  const secretOk = Boolean(secret) && timingSafeEqual(
    createHash("sha256").update(provided).digest(),
    createHash("sha256").update(secret as string).digest());
  if (!secretOk) return jsonError("Unauthorized", 401);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid payload", 422);
  if (!process.env.RESEND_API_KEY) return jsonError("RESEND_API_KEY not configured", 500);
  const { to, hostName, period, amountInr, upiRef, kind } = parsed.data;
  const from = process.env.RESEND_FROM || "payouts@hotspotde.in";
  const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const safeName = esc(hostName), safePeriod = esc(period), safeRef = upiRef ? esc(upiRef) : undefined;
  const subject = kind === "payout" ? `Hotspot De payout ₹${amountInr} — ${safePeriod}` : "Hotspot De: your router appears offline";
  const html = kind === "payout"
    ? `<p>Namaste ${safeName},</p><p>Your Hotspot De earnings payout for <b>${safePeriod}</b> of <b>₹${amountInr}</b> (30% revenue share) has been sent to your UPI${safeRef ? ` (ref: ${safeRef})` : ""}.</p><p>Thank you for sharing your internet with the community!</p><p>— Team Hotspot De</p>`
    : `<p>Namaste ${safeName},</p><p>Your Hotspot De router has been offline for a while, so guests cannot connect and earnings are paused. Please check power and broadband, then restart the router.</p><p>— Team Hotspot De</p>`;
  try {
    const { data, error } = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: `Hotspot De <${from}>`, to, subject, html });
    if (error) { console.error("resend", error); return jsonError("Email send failed", 502); }
    return Response.json({ ok: true, id: data?.id });
  } catch (e) { console.error("resend", e); return jsonError("Email send failed", 502); }
}
