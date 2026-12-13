import { getSql, verifySupabaseUser, jsonError } from "@/lib/server";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

// Admin allowlist: ADMIN_EMAILS env (comma-separated) overrides the default.
const DEFAULT_ADMIN_EMAILS = "osm.rajesh@gmail.com,dskmadargachi@gmail.com";
function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS || DEFAULT_ADMIN_EMAILS)
      .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean),
  );
}

type Sql = NonNullable<ReturnType<typeof getSql>>;

/** Returns { sql, email } for an admin, or an error Response. */
async function requireAdmin(req: Request): Promise<{ sql: Sql; email: string } | Response> {
  const sql = getSql();
  if (!sql) return jsonError("Database not configured", 500, "db_unconfigured");
  const user = await verifySupabaseUser(req);
  if (!user) return jsonError("Unauthorized", 401, "unauthorized");
  const email = (user.email ?? "").toLowerCase();
  if (!email || !adminEmails().has(email)) return jsonError("Admin access only", 403, "forbidden");
  return { sql, email };
}

const num = (v: unknown) => Number(v ?? 0) || 0;
const str = (v: unknown) => (v == null ? null : String(v));
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

export async function GET(req: Request) {
  const gate = await requireAdmin(req);
  if (gate instanceof Response) return gate;
  const { sql } = gate;
  try {
    const [statsRows, hosts, routers, sessions, payouts] = await Promise.all([
      sql`SELECT
        (SELECT COUNT(*) FROM hosts) AS hosts_total,
        (SELECT COUNT(*) FROM routers) AS routers_total,
        (SELECT COUNT(*) FROM routers WHERE status = 'online') AS routers_online,
        (SELECT COUNT(*) FROM guest_sessions
          WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date
              = (now() AT TIME ZONE 'Asia/Kolkata')::date) AS sessions_today,
        (SELECT COUNT(*) FROM guest_sessions
          WHERE date_trunc('month', created_at AT TIME ZONE 'Asia/Kolkata')
              = date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata')) AS sessions_month,
        (SELECT COALESCE(SUM(amount_paise),0) FROM guest_sessions
          WHERE status IN ('approved','active','expired')
            AND date_trunc('month', created_at AT TIME ZONE 'Asia/Kolkata')
              = date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata')) AS revenue_month_paise,
        (SELECT COALESCE(SUM(host_share_paise),0) FROM guest_sessions
          WHERE status IN ('approved','active','expired')
            AND date_trunc('month', created_at AT TIME ZONE 'Asia/Kolkata')
              = date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata')) AS host_share_month_paise,
        (SELECT COUNT(*) FROM payouts WHERE status IN ('pending','processing')) AS payouts_pending_count,
        (SELECT COALESCE(SUM(host_share_paise),0) FROM payouts
          WHERE status IN ('pending','processing')) AS payouts_pending_paise`,
      sql`SELECT id, full_name, email, phone_e164, upi_id, revenue_share_pct,
                 sharing_enabled, kyc_status, created_at
          FROM hosts ORDER BY created_at DESC LIMIT 200`,
      sql`SELECT r.id, r.name, r.gateway_id, r.ssid, r.location_label, r.status,
                 r.last_seen_at, r.firmware, h.full_name AS host_name
          FROM routers r LEFT JOIN hosts h ON h.id = r.host_id
          ORDER BY r.last_seen_at DESC NULLS LAST, r.created_at DESC LIMIT 200`,
      // Anonymised guests only: short phone_hash prefix, never raw phone numbers.
      sql`SELECT g.id, LEFT(g.phone_hash, 8) AS guest_ref, g.pack_id, g.amount_paise,
                 g.host_share_paise, g.status, g.started_at, g.expires_at, g.created_at,
                 h.full_name AS host_name
          FROM guest_sessions g LEFT JOIN hosts h ON h.id = g.host_id
          ORDER BY g.created_at DESC LIMIT 50`,
      sql`SELECT p.id, p.period_start, p.period_end, p.gross_paise, p.host_share_paise,
                 p.upi_id, p.upi_ref, p.status, h.full_name AS host_name
          FROM payouts p LEFT JOIN hosts h ON h.id = p.host_id
          ORDER BY p.period_start DESC, p.created_at DESC LIMIT 100`,
    ]);
    const s = (statsRows[0] ?? {}) as Record<string, unknown>;
    return Response.json({
      adminEmail: gate.email,
      stats: {
        hostsTotal: num(s.hosts_total),
        routersTotal: num(s.routers_total),
        routersOnline: num(s.routers_online),
        sessionsToday: num(s.sessions_today),
        sessionsMonth: num(s.sessions_month),
        revenueMonthPaise: num(s.revenue_month_paise),
        hostShareMonthPaise: num(s.host_share_month_paise),
        payoutsPendingCount: num(s.payouts_pending_count),
        payoutsPendingPaise: num(s.payouts_pending_paise),
      },
      hosts: hosts.map((r) => { const h = r as Record<string, unknown>; return {
        id: String(h.id), name: str(h.full_name), email: str(h.email),
        phone: str(h.phone_e164), upiId: str(h.upi_id),
        revenueSharePct: num(h.revenue_share_pct),
        sharingEnabled: Boolean(h.sharing_enabled),
        kycStatus: str(h.kyc_status), createdAt: iso(h.created_at),
      }; }),
      routers: routers.map((r) => { const x = r as Record<string, unknown>; return {
        id: String(x.id), name: str(x.name), gatewayId: str(x.gateway_id),
        ssid: str(x.ssid), location: str(x.location_label), status: str(x.status),
        lastSeenAt: iso(x.last_seen_at), firmware: str(x.firmware), hostName: str(x.host_name),
      }; }),
      sessions: sessions.map((r) => { const g = r as Record<string, unknown>; return {
        id: String(g.id), guestRef: `guest-${str(g.guest_ref) ?? ""}`,
        packId: str(g.pack_id), amountPaise: num(g.amount_paise),
        hostSharePaise: num(g.host_share_paise), status: str(g.status),
        startedAt: iso(g.started_at), expiresAt: iso(g.expires_at),
        createdAt: iso(g.created_at), hostName: str(g.host_name),
      }; }),
      payouts: payouts.map((r) => { const p = r as Record<string, unknown>; return {
        id: String(p.id),
        periodStart: str(p.period_start)?.slice(0, 10) ?? null,
        periodEnd: str(p.period_end)?.slice(0, 10) ?? null,
        grossPaise: num(p.gross_paise), hostSharePaise: num(p.host_share_paise),
        upiId: str(p.upi_id), upiRef: str(p.upi_ref), status: str(p.status),
        hostName: str(p.host_name),
      }; }),
    });
  } catch (e) {
    console.error("admin overview", e);
    return jsonError("Could not load admin data", 500, "admin_failed");
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const gate = await requireAdmin(req);
  if (gate instanceof Response) return gate;
  const { sql } = gate;
  let body: Record<string, unknown>;
  try { body = (await req.json()) as Record<string, unknown>; }
  catch { return jsonError("Invalid JSON", 400, "invalid_request"); }
  const action = String(body.action ?? "");
  try {
    if (action === "toggle_sharing") {
      const hostId = String(body.hostId ?? "");
      if (!UUID_RE.test(hostId) || typeof body.sharingEnabled !== "boolean")
        return jsonError("Invalid host or value", 400, "invalid_request");
      const rows = await sql`UPDATE hosts SET sharing_enabled = ${body.sharingEnabled}
        WHERE id = ${hostId} RETURNING id, sharing_enabled`;
      if (!rows.length) return jsonError("Host not found", 404, "not_found");
      return Response.json({ ok: true });
    }
    if (action === "set_share") {
      const hostId = String(body.hostId ?? "");
      const pct = Number(body.revenueSharePct);
      if (!UUID_RE.test(hostId) || !Number.isFinite(pct) || pct < 0 || pct > 100)
        return jsonError("Share must be between 0 and 100", 400, "invalid_request");
      const rows = await sql`UPDATE hosts SET revenue_share_pct = ${pct}
        WHERE id = ${hostId} RETURNING id, revenue_share_pct`;
      if (!rows.length) return jsonError("Host not found", 404, "not_found");
      return Response.json({ ok: true });
    }
    if (action === "payout_status") {
      const payoutId = String(body.payoutId ?? "");
      const status = String(body.status ?? "");
      const upiRef = body.upiRef == null ? null : String(body.upiRef).trim().slice(0, 64) || null;
      if (!UUID_RE.test(payoutId) || !["paid", "pending"].includes(status))
        return jsonError("Invalid payout or status", 400, "invalid_request");
      const rows = status === "paid"
        ? await sql`UPDATE payouts SET status = 'paid', upi_ref = COALESCE(${upiRef}, upi_ref)
            WHERE id = ${payoutId} RETURNING id, status`
        : await sql`UPDATE payouts SET status = 'pending' WHERE id = ${payoutId} RETURNING id, status`;
      if (!rows.length) return jsonError("Payout not found", 404, "not_found");
      return Response.json({ ok: true });
    }
    return jsonError("Unknown action", 400, "invalid_request");
  } catch (e) {
    console.error("admin action", action, e);
    return jsonError("Action failed", 500, "admin_failed");
  }
}
