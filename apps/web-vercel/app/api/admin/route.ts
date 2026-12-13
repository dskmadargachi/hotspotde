import { getSql, verifySupabaseUser, jsonError } from "@/lib/server";
import { audit, ensurePlatformSchema, readPlatformConfig } from "@/lib/platform";
export const runtime = "nodejs"; export const dynamic = "force-dynamic";

import { verifyAdminMode } from "@/lib/admin-mode";
import { can, countActiveSuperAdmins, getAdminUser, isRole, listAdminUsers,
  maskEmail, maskPhone, maskUpi, permissionsFor, type AdminUser, type Permission } from "@/lib/rbac";
import { hashPassword, rateLimited, clientIp } from "@/lib/password";
import { createClient } from "@supabase/supabase-js";

type Sql = NonNullable<ReturnType<typeof getSql>>;

/** Admin gate: verified Supabase user + admin-mode token + an ACTIVE
 *  admin_users row. Role/permissions come from the DB, never the client. */
async function requireAdmin(req: Request, perm?: Permission):
  Promise<{ sql: Sql; email: string; me: AdminUser } | Response> {
  const sql = getSql();
  if (!sql) return jsonError("Database not configured", 500, "db_unconfigured");
  const user = await verifySupabaseUser(req);
  if (!user) return jsonError("Unauthorized", 401, "unauthorized");
  const email = (user.email ?? "").toLowerCase();
  if (!email) return jsonError("Admin access only", 403, "forbidden");
  if (!verifyAdminMode(req, email)) return jsonError("Admin mode required", 401, "admin_mode_required");
  await ensurePlatformSchema(sql);
  const me = await getAdminUser(sql, email);
  if (!me) return jsonError("Admin access only", 403, "forbidden");
  if (perm && !can(me.role, perm))
    return jsonError("Your role cannot do this", 403, "insufficient_role");
  return { sql, email, me };
}

const num = (v: unknown) => Number(v ?? 0) || 0;
const str = (v: unknown) => (v == null ? null : String(v));
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

export async function GET(req: Request) {
  if (rateLimited(`admin-get:${clientIp(req)}`, 120, 10 * 60_000)) return jsonError("Too many requests", 429, "rate_limited");
  const gate = await requireAdmin(req, "overview.view");
  if (gate instanceof Response) return gate;
  const { sql, me } = gate;
  const full = can(me.role, "users.view_full");
  try {
    const config = await readPlatformConfig(sql);
    const [statsRows, hosts, routers, sessions, payouts, auditRows, blockedRows, commandRows] = await Promise.all([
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
                 sharing_enabled, kyc_status, account_status, max_guests, created_at
          FROM hosts ORDER BY created_at DESC LIMIT 200`,
      sql`SELECT r.id, r.name, r.gateway_id, r.ssid, r.location_label, r.status,
                 r.last_seen_at, r.firmware, r.config_version, r.config_applied_at, h.full_name AS host_name
          FROM routers r LEFT JOIN hosts h ON h.id = r.host_id
          ORDER BY r.last_seen_at DESC NULLS LAST, r.created_at DESC LIMIT 200`,
      // Anonymised guests only: short phone_hash prefix, never raw phone numbers.
      sql`SELECT g.id, LEFT(g.phone_hash, 8) AS guest_ref, g.pack_id, g.amount_paise,
                 g.host_share_paise, g.status, g.abuse_flagged, g.started_at, g.expires_at, g.created_at,
                 h.full_name AS host_name
          FROM guest_sessions g LEFT JOIN hosts h ON h.id = g.host_id
          ORDER BY g.created_at DESC LIMIT 50`,
      sql`SELECT p.id, p.period_start, p.period_end, p.gross_paise, p.host_share_paise,
                 p.upi_id, p.upi_ref, p.status, h.full_name AS host_name
          FROM payouts p LEFT JOIN hosts h ON h.id = p.host_id
          ORDER BY p.period_start DESC, p.created_at DESC LIMIT 100`,
      can(me.role, "audit.view_all")
        ? sql`SELECT admin_email, action, target, created_at FROM admin_audit ORDER BY created_at DESC LIMIT 100`
        : sql`SELECT admin_email, action, target, created_at FROM admin_audit WHERE admin_email = ${gate.email} ORDER BY created_at DESC LIMIT 100`,
      sql`SELECT LEFT(phone_hash, 8) AS guest_ref, reason, blocked_by, created_at FROM blocked_guests ORDER BY created_at DESC LIMIT 50`,
      sql`SELECT c.id, c.command, c.status, c.created_at, r.name AS router_name
          FROM router_commands c LEFT JOIN routers r ON r.id = c.router_id
          ORDER BY c.created_at DESC LIMIT 30`,
    ]);
    const s = (statsRows[0] ?? {}) as Record<string, unknown>;
    const admins = await listAdminUsers(sql);
    const guestRows = await sql`SELECT LEFT(phone_hash,8) AS ref, COUNT(*) AS sessions,
        COALESCE(SUM(amount_paise),0) AS spent, MAX(created_at) AS last_seen,
        BOOL_OR(abuse_flagged) AS flagged
      FROM guest_sessions GROUP BY phone_hash ORDER BY MAX(created_at) DESC LIMIT 100`;
    return Response.json({
      adminEmail: gate.email,
      me: { ...me, permissions: permissionsFor(me.role) },
      admins: admins.map((a) => full || a.email === gate.email ? a
        : { ...a, email: maskEmail(a.email) }),
      guests: guestRows.map((r) => { const g = r as Record<string, unknown>; return {
        guestRef: `guest-${str(g.ref) ?? ""}`, sessions: num(g.sessions),
        spentPaise: num(g.spent), lastSeenAt: iso(g.last_seen), flagged: Boolean(g.flagged) }; }),
      config,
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
        id: String(h.id), name: str(h.full_name), email: full ? str(h.email) : maskEmail(str(h.email)),
        phone: full ? str(h.phone_e164) : maskPhone(str(h.phone_e164)), upiId: full ? str(h.upi_id) : maskUpi(str(h.upi_id)),
        revenueSharePct: num(h.revenue_share_pct),
        sharingEnabled: Boolean(h.sharing_enabled),
        kycStatus: str(h.kyc_status), accountStatus: str(h.account_status) ?? 'approved',
        maxGuests: num(h.max_guests) || 20, createdAt: iso(h.created_at),
      }; }),
      routers: routers.map((r) => { const x = r as Record<string, unknown>; return {
        id: String(x.id), name: str(x.name), gatewayId: str(x.gateway_id),
        ssid: str(x.ssid), location: str(x.location_label), status: str(x.status),
        lastSeenAt: iso(x.last_seen_at), firmware: str(x.firmware), hostName: str(x.host_name),
        configVersion: x.config_version == null ? null : num(x.config_version),
        configAppliedAt: iso(x.config_applied_at),
      }; }),
      sessions: sessions.map((r) => { const g = r as Record<string, unknown>; return {
        id: String(g.id), guestRef: `guest-${str(g.guest_ref) ?? ""}`,
        packId: str(g.pack_id), amountPaise: num(g.amount_paise),
        hostSharePaise: num(g.host_share_paise), status: str(g.status), abuseFlagged: Boolean(g.abuse_flagged),
        startedAt: iso(g.started_at), expiresAt: iso(g.expires_at),
        createdAt: iso(g.created_at), hostName: str(g.host_name),
      }; }),
      payouts: payouts.map((r) => { const p = r as Record<string, unknown>; return {
        id: String(p.id),
        periodStart: str(p.period_start)?.slice(0, 10) ?? null,
        periodEnd: str(p.period_end)?.slice(0, 10) ?? null,
        grossPaise: num(p.gross_paise), hostSharePaise: num(p.host_share_paise),
        upiId: full ? str(p.upi_id) : maskUpi(str(p.upi_id)), upiRef: str(p.upi_ref), status: str(p.status),
        hostName: str(p.host_name),
      }; }),
      audit: auditRows.map((r) => { const a = r as Record<string, unknown>; return {
        adminEmail: str(a.admin_email), action: str(a.action), target: str(a.target),
        createdAt: iso(a.created_at) }; }),
      blocked: blockedRows.map((r) => { const b = r as Record<string, unknown>; return {
        guestRef: `guest-${str(b.guest_ref) ?? ""}`, reason: str(b.reason),
        blockedBy: full ? str(b.blocked_by) : maskEmail(str(b.blocked_by)), createdAt: iso(b.created_at) }; }),
      commands: commandRows.map((r) => { const c = r as Record<string, unknown>; return {
        id: String(c.id), command: str(c.command), status: str(c.status),
        routerName: str(c.router_name), createdAt: iso(c.created_at) }; }),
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
  if (rateLimited(`admin:${gate.email}:${clientIp(req)}`, 120, 10 * 60 * 1000))
    return jsonError("Too many actions, wait a bit", 429, "rate_limited");
  const ACTION_PERM: Record<string, Permission> = {
    toggle_sharing: "users.suspend", set_share: "settings.edit",
    payout_status: "payouts.manage", save_dns: "dns.edit", save_global: "settings.edit",
    save_packs: "packs.edit", host_status: "users.suspend",
    terminate_session: "sessions.terminate", flag_session: "sessions.flag",
    block_guest: "users.suspend", unblock_guest: "users.suspend",
    router_command: "routers.command", set_role: "roles.manage",
    admin_status: "roles.manage", create_admin: "users.create",
    create_host: "users.create", edit_host: "users.edit",
    reset_host_password: "users.reset_password", update_profile: "profile.edit_own",
    change_own_password: "profile.edit_own",
  };
  const need = ACTION_PERM[action];
  if (!need) return jsonError("Unknown action", 400, "invalid_request");
  if (!can(gate.me.role, need))
    return jsonError("Your role cannot do this", 403, "insufficient_role");
  try {
    if (action === "toggle_sharing") {
      const hostId = String(body.hostId ?? "");
      if (!UUID_RE.test(hostId) || typeof body.sharingEnabled !== "boolean")
        return jsonError("Invalid host or value", 400, "invalid_request");
      const rows = await sql`UPDATE hosts SET sharing_enabled = ${body.sharingEnabled}
        WHERE id = ${hostId} RETURNING id, sharing_enabled`;
      if (!rows.length) return jsonError("Host not found", 404, "not_found");
      await audit(sql, gate.email, action, hostId);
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
      await audit(sql, gate.email, action, hostId, { pct });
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
      await audit(sql, gate.email, action, payoutId, { status });
      return Response.json({ ok: true });
    }

    if (action === "save_dns" || action === "save_global") {
      const cur = await readPlatformConfig(sql);
      const domainList = (v: unknown) => Array.isArray(v)
        ? [...new Set(v.map((x) => String(x).trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
            .filter((x) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(x)))].slice(0, 200) : null;
      let dns = cur.dns; let settings = cur.settings;
      if (action === "save_dns") {
        const d = (body.dns ?? {}) as Record<string, unknown>;
        const cb = domainList(d.customBlock); const al = domainList(d.allow);
        if (!cb || !al) return jsonError("Invalid domain list", 400, "invalid_request");
        dns = { malware: Boolean(d.malware), adult: Boolean(d.adult),
          gambling: Boolean(d.gambling), social: Boolean(d.social), customBlock: cb, allow: al };
      } else {
        const g = (body.settings ?? {}) as Record<string, unknown>;
        const share = Number(g.defaultSharePct); const speed = Number(g.defaultSpeedMbps);
        const trial = Number(g.trialMinutes);
        if (!(share >= 0 && share <= 100) || !(speed >= 1 && speed <= 100) || !(trial >= 1 && trial <= 120))
          return jsonError("Invalid global settings", 400, "invalid_request");
        settings = { defaultSharePct: share, defaultSpeedMbps: speed, trialMinutes: trial,
          maintenance: Boolean(g.maintenance),
          announcement: String(g.announcement ?? "").trim().slice(0, 200) };
      }
      const rows = await sql`UPDATE platform_config
        SET dns = ${JSON.stringify(dns)}::jsonb, settings = ${JSON.stringify(settings)}::jsonb,
            version = version + 1, updated_by = ${gate.email}, updated_at = now()
        WHERE id = 1 RETURNING version`;
      await audit(sql, gate.email, action, "platform_config", { version: rows[0]?.version });
      return Response.json({ ok: true, version: Number(rows[0]?.version ?? cur.version + 1) });
    }
    if (action === "host_status") {
      const hostId = String(body.hostId ?? ""); const status = String(body.status ?? "");
      if (status === "suspended" && gate.me.role !== "super_admin") {
        const target = await sql`SELECT lower(email) AS email FROM hosts WHERE id = ${hostId}`;
        const tEmail = String((target[0] as Record<string, unknown>)?.email ?? "");
        const tAdmin = tEmail ? await getAdminUser(sql, tEmail) : null;
        if (tAdmin?.role === "super_admin")
          return jsonError("Super admin cannot be suspended", 403, "protected");
      }
      if (!UUID_RE.test(hostId) || !["approved", "suspended", "pending"].includes(status))
        return jsonError("Invalid host or status", 400, "invalid_request");
      const rows = await sql`UPDATE hosts SET account_status = ${status},
        sharing_enabled = CASE WHEN ${status} = 'suspended' THEN FALSE ELSE sharing_enabled END
        WHERE id = ${hostId} RETURNING id`;
      if (!rows.length) return jsonError("Host not found", 404, "not_found");
      await audit(sql, gate.email, action, hostId, { status });
      return Response.json({ ok: true });
    }
    if (action === "terminate_session" || action === "flag_session" || action === "block_guest") {
      const sessionId = String(body.sessionId ?? "");
      if (!UUID_RE.test(sessionId)) return jsonError("Invalid session", 400, "invalid_request");
      if (action === "terminate_session") {
        const rows = await sql`UPDATE guest_sessions SET status = 'terminated'
          WHERE id = ${sessionId} AND status IN ('approved','active','pending') RETURNING id`;
        if (!rows.length) return jsonError("Session not active", 404, "not_found");
      } else if (action === "flag_session") {
        const rows = await sql`UPDATE guest_sessions SET abuse_flagged = NOT abuse_flagged
          WHERE id = ${sessionId} RETURNING id`;
        if (!rows.length) return jsonError("Session not found", 404, "not_found");
      } else {
        // Block by phone_hash resolved server-side; raw number never exposed.
        const rows = await sql`INSERT INTO blocked_guests (phone_hash, reason, blocked_by)
          SELECT phone_hash, ${String(body.reason ?? "Blocked by admin").slice(0, 200)}, ${gate.email}
          FROM guest_sessions WHERE id = ${sessionId}
          ON CONFLICT (phone_hash) DO UPDATE SET reason = EXCLUDED.reason RETURNING phone_hash`;
        if (!rows.length) return jsonError("Session not found", 404, "not_found");
        await sql`UPDATE guest_sessions SET status = 'terminated'
          WHERE phone_hash = (SELECT phone_hash FROM guest_sessions WHERE id = ${sessionId})
            AND status IN ('approved','active','pending')`;
      }
      await audit(sql, gate.email, action, sessionId);
      return Response.json({ ok: true });
    }
    if (action === "unblock_guest") {
      const ref = String(body.guestRef ?? "").replace(/^guest-/, "");
      if (!/^[0-9a-f]{8}$/i.test(ref)) return jsonError("Invalid guest ref", 400, "invalid_request");
      await sql`DELETE FROM blocked_guests WHERE LEFT(phone_hash, 8) = ${ref}`;
      await audit(sql, gate.email, action, ref);
      return Response.json({ ok: true });
    }
    if (action === "router_command") {
      const routerId = String(body.routerId ?? ""); const command = String(body.command ?? "");
      if (!UUID_RE.test(routerId) || !["restart", "config_refresh"].includes(command))
        return jsonError("Invalid router or command", 400, "invalid_request");
      const rows = await sql`INSERT INTO router_commands (router_id, command, created_by)
        SELECT id, ${command}, ${gate.email} FROM routers WHERE id = ${routerId} RETURNING id`;
      if (!rows.length) return jsonError("Router not found", 404, "not_found");
      await audit(sql, gate.email, action, routerId, { command });
      return Response.json({ ok: true });
    }
    if (action === "save_packs") {
      const packs = Array.isArray(body.packs) ? body.packs : null;
      if (!packs || packs.length > 10) return jsonError("Invalid packs", 400, "invalid_request");
      const clean = [];
      for (const x of packs as Record<string, unknown>[]) {
        const id = String(x.id ?? ""); const price = Number(x.priceInr);
        const gb = x.dataGb == null ? null : Number(x.dataGb);
        const mins = Number(x.validityMinutes);
        if (!/^[a-z0-9_]{2,20}$/.test(id) || !(price >= 0 && price <= 10000)
          || (gb !== null && !(gb > 0 && gb <= 1000)) || !(mins >= 1 && mins <= 43200))
          return jsonError("Invalid pack values", 400, "invalid_request");
        clean.push({ id, priceInr: price, dataGb: gb, validityMinutes: mins });
      }
      const rows = await sql`UPDATE platform_config SET packs = ${JSON.stringify(clean)}::jsonb,
        version = version + 1, updated_by = ${gate.email}, updated_at = now()
        WHERE id = 1 RETURNING version`;
      await audit(sql, gate.email, action, "packs", { count: clean.length });
      return Response.json({ ok: true, version: Number(rows[0]?.version ?? 0),
        note: "Pack prices saved to platform config. Worker catalogue applies them at next worker deploy/wiring." });
    }
    if (action === "set_role" || action === "admin_status") {
      const targetEmail = String(body.email ?? "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(targetEmail))
        return jsonError("Invalid email", 400, "invalid_request");
      const rows = await sql`SELECT * FROM admin_users WHERE email = ${targetEmail}`;
      if (!rows.length) return jsonError("Admin not found", 404, "not_found");
      const target = rows[0] as Record<string, unknown>;
      const wasSuper = target.role === "super_admin" && target.status === "active";
      if (action === "set_role") {
        if (!isRole(body.role)) return jsonError("Invalid role", 400, "invalid_request");
        if (wasSuper && body.role !== "super_admin" && (await countActiveSuperAdmins(sql)) <= 1)
          return jsonError("Last super admin cannot be demoted", 403, "protected");
        await sql`UPDATE admin_users SET role = ${body.role}, updated_at = now() WHERE email = ${targetEmail}`;
        await audit(sql, gate.email, action, targetEmail, { role: body.role });
      } else {
        const status = String(body.status ?? "");
        if (!["active", "suspended"].includes(status))
          return jsonError("Invalid status", 400, "invalid_request");
        if (wasSuper && status === "suspended" && (await countActiveSuperAdmins(sql)) <= 1)
          return jsonError("Last super admin cannot be suspended", 403, "protected");
        await sql`UPDATE admin_users SET status = ${status}, updated_at = now() WHERE email = ${targetEmail}`;
        await audit(sql, gate.email, action, targetEmail, { status });
      }
      return Response.json({ ok: true });
    }
    if (action === "create_admin" || action === "create_host") {
      const name = String(body.name ?? "").trim().slice(0, 80);
      const email = String(body.email ?? "").trim().toLowerCase();
      const phoneRaw = String(body.phone ?? "").replace(/\D/g, "").slice(-10);
      const tempPassword = String(body.tempPassword ?? "");
      if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
        return jsonError("Name and valid email required", 400, "invalid_request");
      if (action === "create_host" && phoneRaw.length !== 10)
        return jsonError("Valid 10-digit mobile required", 400, "invalid_request");
      if (action === "create_admin" && !isRole(body.role))
        return jsonError("Invalid role", 400, "invalid_request");
      // Create the Supabase Auth user so they can sign in. With a service
      // key: confirmed user with temp password. Without: signUp sends a
      // confirmation email; they set password via forgot-password.
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const svc = process.env.SUPABASE_SERVICE_ROLE_KEY;
      const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      let authNote = "Account record created. Ask them to use Forgot password to set a password.";
      let supabaseUserId: string | null = null;
      if (url && svc && tempPassword.length >= 8) {
        const admin = createClient(url, svc, { auth: { persistSession: false } });
        const { data, error } = await admin.auth.admin.createUser({
          email, password: tempPassword, email_confirm: true,
          user_metadata: { full_name: name } });
        if (error) return jsonError(error.message, 400, "auth_create_failed");
        supabaseUserId = data.user?.id ?? null;
        authNote = "Login created with the temporary password you set. Ask them to change it after first login.";
      } else if (url && anon) {
        const anonClient = createClient(url, anon, { auth: { persistSession: false } });
        const { data, error } = await anonClient.auth.signUp({
          email, password: tempPassword.length >= 8 ? tempPassword : `Tmp-${Math.random().toString(36).slice(2)}-${Date.now()}`,
          options: { data: { full_name: name } } });
        if (error && !/already/i.test(error.message))
          return jsonError(error.message, 400, "auth_create_failed");
        supabaseUserId = data?.user?.id ?? null;
        authNote = "Confirmation email sent. They confirm, then set password via Forgot password if needed. (Set SUPABASE_SERVICE_ROLE_KEY in Vercel for direct temp-password creation.)";
      }
      if (action === "create_admin") {
        await sql`INSERT INTO admin_users (email, name, role, created_by)
          VALUES (${email}, ${name}, ${body.role}, ${gate.email})
          ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role,
            status = 'active', updated_at = now()`;
        await audit(sql, gate.email, action, email, { role: body.role });
      } else {
        const share = Number(body.revenueSharePct ?? 50);
        await sql`INSERT INTO hosts (full_name, email, phone_e164, supabase_user_id,
            revenue_share_pct, password_hash, account_status)
          VALUES (${name}, ${email}, ${"+91" + phoneRaw}, ${supabaseUserId},
            ${share >= 0 && share <= 100 ? share : 50},
            ${tempPassword.length >= 8 ? hashPassword(tempPassword) : null}, 'approved')
          ON CONFLICT (phone_e164) DO NOTHING`;
        await audit(sql, gate.email, action, email, { phone: maskPhone("+91" + phoneRaw) });
      }
      return Response.json({ ok: true, note: authNote });
    }
    if (action === "edit_host") {
      const hostId = String(body.hostId ?? "");
      if (!UUID_RE.test(hostId)) return jsonError("Invalid host", 400, "invalid_request");
      const name = body.name == null ? null : String(body.name).trim().slice(0, 80) || null;
      const upi = body.upiId == null ? null : String(body.upiId).trim().slice(0, 80) || null;
      const rows = await sql`UPDATE hosts SET
          full_name = COALESCE(${name}, full_name), upi_id = COALESCE(${upi}, upi_id),
          updated_at = now() WHERE id = ${hostId} RETURNING id`;
      if (!rows.length) return jsonError("Host not found", 404, "not_found");
      await audit(sql, gate.email, action, hostId);
      return Response.json({ ok: true });
    }
    if (action === "reset_host_password") {
      const hostId = String(body.hostId ?? "");
      const tempPassword = String(body.tempPassword ?? "");
      if (!UUID_RE.test(hostId)) return jsonError("Invalid host", 400, "invalid_request");
      const rows = await sql`SELECT email, supabase_user_id, password_hash FROM hosts WHERE id = ${hostId}`;
      if (!rows.length) return jsonError("Host not found", 404, "not_found");
      const host = rows[0] as Record<string, unknown>;
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const svc = process.env.SUPABASE_SERVICE_ROLE_KEY;
      const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      let note: string;
      if (tempPassword.length >= 8 && host.password_hash) {
        await sql`UPDATE hosts SET password_hash = ${hashPassword(tempPassword)} WHERE id = ${hostId}`;
        note = "Temporary password set. Share it with the host privately; ask them to change it.";
      } else if (tempPassword.length >= 8 && url && svc && host.supabase_user_id) {
        const admin = createClient(url, svc, { auth: { persistSession: false } });
        const { error } = await admin.auth.admin.updateUserById(
          String(host.supabase_user_id), { password: tempPassword });
        if (error) return jsonError(error.message, 400, "reset_failed");
        note = "Temporary password set. Share it with the host privately; ask them to change it.";
      } else if (url && anon && host.email) {
        const anonClient = createClient(url, anon, { auth: { persistSession: false } });
        const { error } = await anonClient.auth.resetPasswordForEmail(String(host.email), {
          redirectTo: "https://hotspotde.vercel.app/host/reset" });
        if (error) return jsonError(error.message, 400, "reset_failed");
        note = "Password reset link emailed to the host. (For direct temp-password reset, set SUPABASE_SERVICE_ROLE_KEY in Vercel.)";
      } else {
        return jsonError("No reset route for this host (no email/password on file)", 400, "reset_unavailable");
      }
      await audit(sql, gate.email, action, hostId);
      return Response.json({ ok: true, note });
    }
    if (action === "update_profile") {
      const name = body.name == null ? null : String(body.name).trim().slice(0, 80) || null;
      const avatar = body.avatarUrl == null ? null : String(body.avatarUrl);
      if (avatar && !(avatar.startsWith("data:image/") && avatar.length <= 300000))
        return jsonError("Avatar image too large (max ~200 KB)", 400, "invalid_request");
      await sql`UPDATE admin_users SET name = COALESCE(${name}, name),
        avatar_url = COALESCE(${avatar}, avatar_url), updated_at = now()
        WHERE email = ${gate.email}`;
      await audit(sql, gate.email, action, gate.email);
      return Response.json({ ok: true });
    }
    if (action === "change_own_password") {
      const current = String(body.currentPassword ?? "");
      const next = String(body.newPassword ?? "");
      if (next.length < 8) return jsonError("New password must be 8+ characters", 400, "weak_password");
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !anon) return jsonError("Auth not configured", 500, "auth_unconfigured");
      const client = createClient(url, anon, { auth: { persistSession: false } });
      const { data, error } = await client.auth.signInWithPassword({ email: gate.email, password: current });
      if (error || !data.session) return jsonError("Current password is wrong", 401, "bad_credentials");
      const authed = createClient(url, anon, { auth: { persistSession: false },
        global: { headers: { Authorization: `Bearer ${data.session.access_token}` } } });
      const { error: upErr } = await authed.auth.updateUser({ password: next });
      if (upErr) return jsonError(upErr.message, 400, "change_failed");
      await audit(sql, gate.email, action, gate.email);
      return Response.json({ ok: true, note: "Password changed. Use the new password next admin entry." });
    }
    return jsonError("Unknown action", 400, "invalid_request");
  } catch (e) {
    console.error("admin action", action, e);
    return jsonError("Action failed", 500, "admin_failed");
  }
}
