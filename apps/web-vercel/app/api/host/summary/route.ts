import { getSql, verifySupabaseUser, supabaseConfigured, jsonError } from "@/lib/server";
import { ensurePlatformSchema } from "@/lib/platform";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";
const DEMO = { demo: true, hostName: "Demo Host", routerOnline: true, guestsNow: 3,
  guestIds: ["guest-8f3a","guest-21bc","guest-9d04"], earningsTodayInr: 42, earningsMonthInr: 1180,
  payouts: [{ id:"p1", period:"Nov 2026", amountInr:1045, status:"paid", upiRef:"UPI/DEMO123" }],
  settings: { sharingOn:true, speedLimitMbps:10, openTime:"07:00", closeTime:"23:00" } };

export async function GET(req: Request) {
  const sql = getSql();
  if (!sql || !supabaseConfigured()) return Response.json(DEMO); // clearly-marked demo fallback
  const user = await verifySupabaseUser(req);
  if (!user) return jsonError("Unauthorized", 401, "unauthorized");
  try {
    await ensurePlatformSchema(sql);
    const hosts = await sql`SELECT * FROM hosts WHERE supabase_user_id::text = ${user.id} OR lower(email) = lower(${user.email ?? ""}) LIMIT 1`;
    if (!hosts.length) return jsonError("Host profile not found", 404, "host_not_found");
    const host = hosts[0] as Record<string, unknown>;
    const hostId = host.id as string;
    // Anonymised guests only: short hash prefix, never raw phone numbers.
    const active = await sql`SELECT LEFT(md5(COALESCE(phone_hash, id::text)), 4) AS anon
      FROM guest_sessions WHERE host_id = ${hostId} AND status IN ('approved','active') AND expires_at > now() LIMIT 50`;
    // host_share_paise is materialised at approval time (host's revenue_share_pct, default 50%); convert to INR.
    const earn = await sql`SELECT
        COALESCE(SUM(host_share_paise) FILTER (WHERE created_at::date = CURRENT_DATE),0) AS today,
        COALESCE(SUM(host_share_paise) FILTER (WHERE date_trunc('month',created_at) = date_trunc('month',now())),0) AS month
      FROM guest_sessions WHERE host_id = ${hostId} AND status IN ('approved','active','expired')`;
    const payouts = await sql`SELECT id, period_start, period_end, host_share_paise, status, upi_ref FROM payouts
      WHERE host_id = ${hostId} ORDER BY period_start DESC LIMIT 12`;
    const routerRows = await sql`SELECT id, status, name, ssid, location_label, last_seen_at, config_version FROM routers WHERE host_id = ${hostId}
      ORDER BY last_seen_at DESC NULLS LAST LIMIT 1`;
    const usage = await sql`SELECT COUNT(*) AS sessions_month,
        COALESCE(SUM(bytes_up + bytes_down),0) AS bytes_month
      FROM guest_sessions WHERE host_id = ${hostId}
        AND date_trunc('month',created_at) = date_trunc('month',now())`;
    const pending = await sql`SELECT COALESCE(SUM(host_share_paise),0) AS paise, COUNT(*) AS n
      FROM payouts WHERE host_id = ${hostId} AND status IN ('pending','processing')`;
    const shareTodayPaise = Number((earn[0] as Record<string,unknown>)?.today ?? 0);
    const shareMonthPaise = Number((earn[0] as Record<string,unknown>)?.month ?? 0);
    const hours = (host.operating_hours ?? {}) as Record<string, unknown>;
    return Response.json({
      demo: false, hostName: host.full_name ?? user.email,
      revenueSharePct: Number(host.revenue_share_pct ?? 50),
      upiId: host.upi_id ? String(host.upi_id) : "",
      accountStatus: String(host.account_status ?? "approved"),
      sessionsMonth: Number((usage[0] as Record<string,unknown>)?.sessions_month ?? 0),
      dataSharedBytes: Number((usage[0] as Record<string,unknown>)?.bytes_month ?? 0),
      payoutPendingInr: Math.round(Number((pending[0] as Record<string,unknown>)?.paise ?? 0) / 100),
      routerName: (routerRows[0] as Record<string,unknown>)?.name ?? null,
      routerSsid: (routerRows[0] as Record<string,unknown>)?.ssid ?? null,
      routerLocation: (routerRows[0] as Record<string,unknown>)?.location_label ?? null,
      routerLastSeenAt: (routerRows[0] as Record<string,unknown>)?.last_seen_at
        ? new Date((routerRows[0] as Record<string,unknown>).last_seen_at as string).toISOString() : null,
      routerId: (routerRows[0] as Record<string,unknown>)?.id ?? undefined,
      routerOnline: (routerRows[0] as Record<string,unknown>)?.status === "online",
      guestsNow: active.length, guestIds: active.map((r) => `guest-${(r as Record<string,unknown>).anon}`),
      earningsTodayInr: Math.round(shareTodayPaise / 100), earningsMonthInr: Math.round(shareMonthPaise / 100),
      payouts: payouts.map((p) => { const r = p as Record<string,unknown>; return {
        id: String(r.id), period: `${String(r.period_start ?? "").slice(0,10)} – ${String(r.period_end ?? "").slice(0,10)}`,
        amountInr: Math.round(Number(r.host_share_paise ?? 0) / 100),
        status: String(r.status ?? "pending"), upiRef: r.upi_ref ? String(r.upi_ref) : undefined }; }),
      settings: { sharingOn: Boolean(host.sharing_enabled ?? true),
        speedLimitMbps: Math.max(1, Math.round(Number(host.speed_limit_kbps ?? 30720) / 1024)),
        openTime: String(hours.start ?? "06:00").slice(0,5), closeTime: String(hours.end ?? "23:00").slice(0,5),
        maxGuests: Number(host.max_guests ?? 20) },
    });
  } catch (e) { console.error("host summary", e); return jsonError("Could not load host summary", 500, "summary_failed"); }
}
