/** Single-role model: a visitor is exactly one of guest, host, or admin.
 *  Admin = signed-in Supabase user on the admin allowlist (mirrors the
 *  server-side list in app/api/admin/route.ts; the API still enforces it).
 *  Host = any other signed-in Supabase user. Guest = everyone else. */
export type Role = "guest" | "host" | "admin";

const DEFAULT_ADMIN_EMAILS = "osm.rajesh@gmail.com,dskmadargachi@gmail.com";

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const list = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || DEFAULT_ADMIN_EMAILS)
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

export function roleForEmail(email: string | null | undefined): Role {
  if (!email) return "guest";
  return isAdminEmail(email) ? "admin" : "host";
}

export const GUEST_PHONE_KEY = "hotspotde-guest-phone";
