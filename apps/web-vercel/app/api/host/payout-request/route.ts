import { getSql, resolveHost, hasHostCredential, jsonError } from "@/lib/server";
import { ensurePlatformSchema } from "@/lib/platform";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

/** Host requests payout of this month's share. Creates a pending payout row
 *  the admin sees in the panel. One pending request at a time. */
export async function POST(req: Request) {
  const sql = getSql();
  if (!sql) return jsonError("Payouts are not set up yet", 503, "not_configured");
  try {
    await ensurePlatformSchema(sql);
    const host = await resolveHost(req);
    if (!host) {
      const authed = await hasHostCredential(req);
      return authed
        ? jsonError("Host profile not found", 404, "host_not_found")
        : jsonError("Unauthorized", 401, "unauthorized");
    }
    if (host.account_status === "suspended") return jsonError("Your account is suspended. Contact support.", 403, "suspended");
    if (!host.upi_id) return jsonError("Add your UPI ID first", 422, "upi_missing");
    const pending = await sql`SELECT id FROM payouts WHERE host_id = ${host.id}
      AND status IN ('pending','processing') LIMIT 1`;
    if (pending.length) return Response.json({ ok: true, alreadyPending: true });
    const earn = await sql`SELECT COALESCE(SUM(amount_paise),0) AS gross,
        COALESCE(SUM(host_share_paise),0) AS share
      FROM guest_sessions WHERE host_id = ${host.id}
        AND status IN ('approved','active','expired')
        AND date_trunc('month',created_at) = date_trunc('month',now())`;
    const gross = Number((earn[0] as Record<string, unknown>)?.gross ?? 0);
    const totalShare = Number((earn[0] as Record<string, unknown>)?.share ?? 0);
    // Never pay the same month twice: subtract payouts already paid or
    // in flight for this period; only the remainder can be requested.
    const paidRows = await sql`SELECT COALESCE(SUM(host_share_paise),0) AS paid
      FROM payouts WHERE host_id = ${host.id}
        AND status IN ('paid','processing')
        AND period_start = date_trunc('month',now())::date`;
    const alreadyPaid = Number((paidRows[0] as Record<string, unknown>)?.paid ?? 0);
    const share = totalShare - alreadyPaid;
    if (share <= 0) return jsonError(
      alreadyPaid > 0 ? "This month's earnings are already paid out" : "No earnings to pay out yet",
      422, alreadyPaid > 0 ? "already_paid" : "no_earnings");
    await sql`INSERT INTO payouts (host_id, period_start, period_end, gross_paise, host_share_paise, upi_id, status)
      VALUES (${host.id}, date_trunc('month',now())::date,
              (date_trunc('month',now()) + interval '1 month - 1 day')::date,
              ${gross}, ${share}, ${host.upi_id}, 'pending')
      ON CONFLICT (host_id, period_start, period_end)
      DO UPDATE SET gross_paise = EXCLUDED.gross_paise,
                    host_share_paise = EXCLUDED.host_share_paise,
                    upi_id = EXCLUDED.upi_id, status = 'pending'
      WHERE payouts.status = 'pending'`;
    return Response.json({ ok: true, amountInr: Math.round(share / 100) });
  } catch (e) {
    console.error("payout request", e);
    return jsonError("Could not request payout", 500, "payout_failed");
  }
}
