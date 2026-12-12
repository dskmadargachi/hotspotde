import { createHmac, timingSafeEqual } from "node:crypto";
import { getSql, jsonError } from "@/lib/server";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
/** Razorpay webhook: verify HMAC-SHA256 of the RAW body with RAZORPAY_WEBHOOK_SECRET,
 *  then mark the payment / guest session paid in Neon. Configure in Razorpay Dashboard
 *  -> Webhooks -> https://portal.hotspotde.in/api/payments/razorpay-webhook (payment.captured). */
export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return jsonError("Webhook not configured", 500);
  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") || "";
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  const a = Buffer.from(signature), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return jsonError("Invalid signature", 400);
  let event: { event?: string; payload?: { payment?: { entity?: Record<string, unknown> } } };
  try { event = JSON.parse(raw); } catch { return jsonError("Invalid JSON", 400); }
  const entity = event.payload?.payment?.entity;
  const sql = getSql();
  if (sql && entity && (event.event === "payment.captured" || event.event === "payment.authorized")) {
    const paymentId = String(entity.id ?? "");
    const orderId = String(entity.order_id ?? "");
    const amountPaise = Number(entity.amount ?? 0); // Razorpay amounts are already in paise
    const notes = (entity.notes ?? {}) as Record<string, string>;
    try {
      await sql`INSERT INTO payments (provider, provider_payment_id, provider_order_id, amount_paise, status, raw_webhook)
        VALUES ('razorpay', ${paymentId}, ${orderId}, ${amountPaise}, 'captured', ${JSON.stringify(entity)}::jsonb)
        ON CONFLICT (provider_payment_id) DO UPDATE SET status='captured', raw_webhook=EXCLUDED.raw_webhook`;
      if (notes.sessionId) {
        // notes.sessionId is the captive-portal session uuid (guest_sessions.portal_session_id).
        await sql`UPDATE guest_sessions SET payment_ref=${paymentId}
          WHERE portal_session_id=${notes.sessionId}`;
        await sql`UPDATE payments SET guest_session_id =
          (SELECT id FROM guest_sessions WHERE portal_session_id=${notes.sessionId} LIMIT 1)
          WHERE provider_payment_id=${paymentId}`;
      }
    } catch (e) { console.error("razorpay webhook db", e); return jsonError("DB update failed", 500); } // Razorpay will retry
  }
  return Response.json({ ok: true });
}
