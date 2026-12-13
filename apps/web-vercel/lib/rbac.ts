import { adminEmails } from "@/lib/admin-mode";
import type { Sql } from "@/lib/platform";

/** Role-based access control for the admin panel.
 *  super_admin (software owner) > admin > support.
 *  Role always comes from the DB (admin_users), never from the client.
 *  The env allowlist emails are seeded as super_admin on first use. */
export type AdminRole = "super_admin" | "admin" | "support";
export type Permission =
  | "overview.view" | "users.view_masked" | "users.view_full" | "users.create"
  | "users.edit" | "users.suspend" | "users.reset_password" | "roles.manage"
  | "dns.edit" | "settings.edit" | "packs.edit" | "payouts.manage"
  | "routers.command" | "sessions.terminate" | "sessions.flag"
  | "audit.view_all" | "audit.view_own" | "profile.edit_own";

const MATRIX: Record<AdminRole, Permission[]> = {
  super_admin: [
    "overview.view", "users.view_masked", "users.view_full", "users.create",
    "users.edit", "users.suspend", "users.reset_password", "roles.manage",
    "dns.edit", "settings.edit", "packs.edit", "payouts.manage",
    "routers.command", "sessions.terminate", "sessions.flag",
    "audit.view_all", "audit.view_own", "profile.edit_own",
  ],
  admin: [
    "overview.view", "users.view_masked", "users.suspend",
    "dns.edit", "payouts.manage", "routers.command",
    "sessions.terminate", "sessions.flag", "audit.view_own", "profile.edit_own",
  ],
  support: [
    "overview.view", "users.view_masked",
    "sessions.terminate", "sessions.flag", "audit.view_own", "profile.edit_own",
  ],
};
export const permissionsFor = (role: AdminRole): Permission[] => MATRIX[role];
export const can = (role: AdminRole, perm: Permission): boolean => MATRIX[role].includes(perm);
export const isRole = (v: unknown): v is AdminRole =>
  v === "super_admin" || v === "admin" || v === "support";

export type AdminUser = {
  email: string; name: string | null; avatarUrl: string | null;
  role: AdminRole; status: "active" | "suspended";
  createdAt: string | null; lastLoginAt: string | null;
};

let ready: Promise<void> | null = null;
export function ensureAdminSchema(sql: Sql): Promise<void> {
  ready ??= (async () => {
    await sql`CREATE TABLE IF NOT EXISTS admin_users (
      email TEXT PRIMARY KEY,
      name TEXT,
      avatar_url TEXT,
      role TEXT NOT NULL DEFAULT 'support'
        CHECK (role IN ('super_admin','admin','support')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
      created_by TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      last_login_at TIMESTAMPTZ)`;
    // Seed the owner's allowlist emails as super_admin (idempotent;
    // never downgrades an existing row).
    for (const email of adminEmails()) {
      await sql`INSERT INTO admin_users (email, role, created_by)
        VALUES (${email}, 'super_admin', 'seed') ON CONFLICT (email) DO NOTHING`;
    }
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

const mapAdmin = (r: Record<string, unknown>): AdminUser => ({
  email: String(r.email),
  name: r.name ? String(r.name) : null,
  avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
  role: isRole(r.role) ? r.role : "support",
  status: r.status === "suspended" ? "suspended" : "active",
  createdAt: r.created_at ? new Date(r.created_at as string).toISOString() : null,
  lastLoginAt: r.last_login_at ? new Date(r.last_login_at as string).toISOString() : null,
});

/** Admin profile for an email, or null if not an admin / suspended. */
export async function getAdminUser(sql: Sql, email: string): Promise<AdminUser | null> {
  await ensureAdminSchema(sql);
  const rows = await sql`SELECT * FROM admin_users WHERE email = ${email.toLowerCase()} LIMIT 1`;
  if (!rows.length) return null;
  const u = mapAdmin(rows[0] as Record<string, unknown>);
  return u.status === "active" ? u : null;
}
export async function listAdminUsers(sql: Sql): Promise<AdminUser[]> {
  await ensureAdminSchema(sql);
  const rows = await sql`SELECT * FROM admin_users ORDER BY
    CASE role WHEN 'super_admin' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, created_at`;
  return rows.map((r) => mapAdmin(r as Record<string, unknown>));
}
export async function countActiveSuperAdmins(sql: Sql): Promise<number> {
  const rows = await sql`SELECT COUNT(*) AS n FROM admin_users
    WHERE role = 'super_admin' AND status = 'active'`;
  return Number((rows[0] as Record<string, unknown>)?.n ?? 0);
}

export const maskEmail = (e: string | null): string | null => {
  if (!e) return null;
  const [u, d] = e.split("@");
  if (!d) return "***";
  return `${u.slice(0, 2)}***@${d}`;
};
export const maskPhone = (p: string | null): string | null =>
  !p ? null : p.length > 4 ? `${p.slice(0, 3)}•••••${p.slice(-2)}` : "••••";
export const maskUpi = (u: string | null): string | null => {
  if (!u) return null;
  const [a, b] = u.split("@");
  return b ? `${a.slice(0, 2)}***@${b}` : "***";
};
