/** Single-role model: a visitor is exactly one of guest, host, or admin.
 *  Signing in (even with an admin-allowlisted email) makes you a HOST only.
 *  Admin is a separate mode entered deliberately at /admin with password
 *  re-entry; the server issues a short-lived admin-mode token and admin
 *  APIs require it. Host UI never shows admin links. */
export type Role = "guest" | "host" | "admin";

const DEFAULT_ADMIN_EMAILS = "osm.rajesh@gmail.com,dskmadargachi@gmail.com";

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const list = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || DEFAULT_ADMIN_EMAILS)
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

export function roleForEmail(email: string | null | undefined): Role {
  // Email sign-in is ALWAYS host. Admin needs explicit admin mode.
  return email ? "host" : "guest";
}

export const ADMIN_MODE_KEY = "hotspotde-admin-mode";
/** Admin-mode session (sessionStorage: ends when the tab closes).
 *  token = server-issued admin-mode token sent as x-admin-token. */
export type AdminMode = { email: string; token: string; expiresAt: number };
export function isAdminModeValid(m: AdminMode | null | undefined): m is AdminMode {
  return !!m && !!m.email && !!m.token && m.expiresAt > Date.now();
}

export const GUEST_PHONE_KEY = "hotspotde-guest-phone";

export const GUEST_SESSION_KEY = "hotspotde-guest-session";

/** Persisted guest login: phone + the worker-issued guest JWT, so a
 *  verified guest stays logged in across tabs and refreshes until the
 *  token really expires or they log out explicitly. */
export type GuestSession = { phone: string; token: string; expiresAt: number };

/** Read exp (and sessionId) from a guest JWT without verifying it —
 *  the worker still verifies the signature on every API call. */
export function guestTokenClaims(token: string): { exp?: number; sessionId?: string } {
  try {
    const part = token.split(".")[1];
    if (!part) return {};
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    const claims = JSON.parse(json) as { exp?: number; sessionId?: string };
    return claims;
  } catch { return {}; }
}

export function makeGuestSession(phone: string, token: string): GuestSession {
  const { exp } = guestTokenClaims(token);
  // Worker JWTs live 30 min; demo/unknown tokens get the same window.
  return { phone, token, expiresAt: exp ? exp * 1000 : Date.now() + 30 * 60 * 1000 };
}

export function isGuestSessionValid(s: GuestSession | null | undefined): s is GuestSession {
  return !!s && !!s.phone && !!s.token && s.expiresAt > Date.now();
}

export const HOST_SESSION_KEY = "hotspotde-host-session";

/** Persisted mobile-OTP host login: the app-issued host session token
 *  (sent as x-host-token to host APIs), kept across tabs/refresh until
 *  logout or token expiry. Email hosts use the Supabase session instead. */
export type HostSession = { token: string; phone: string; name: string; expiresAt: number };

export function isHostSessionValid(s: HostSession | null | undefined): s is HostSession {
  return !!s && !!s.token && s.expiresAt > Date.now();
}
