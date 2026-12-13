import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/** Server-only admin-mode tokens. Issued ONLY by POST /api/admin/enter
 *  after password re-entry + allowlist check. Admin APIs require this
 *  token (x-admin-token) IN ADDITION to a verified Supabase user on the
 *  allowlist — a plain host sign-in can never reach admin data, even
 *  with the owner's email. 2-hour expiry; client keeps it in
 *  sessionStorage so closing the tab ends admin mode. */
const DEFAULT_ADMIN_EMAILS = "osm.rajesh@gmail.com,dskmadargachi@gmail.com";
export function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS || DEFAULT_ADMIN_EMAILS)
      .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean),
  );
}
function secret(): string | null {
  if (process.env.ADMIN_MODE_SECRET) return process.env.ADMIN_MODE_SECRET;
  if (process.env.HOST_SESSION_SECRET) return `admin:${process.env.HOST_SESSION_SECRET}`;
  if (process.env.DATABASE_URL) return createHash("sha256").update(`admin-mode:${process.env.DATABASE_URL}`).digest("hex");
  return null;
}
const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");
export function signAdminMode(email: string): { token: string; expiresAt: number } | null {
  const s = secret(); if (!s) return null;
  const now = Math.floor(Date.now() / 1000);
  const exp = now + 2 * 3600;
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify({ aud: "admin-mode", sub: email.toLowerCase(), iat: now, exp }));
  const sig = createHmac("sha256", s).update(`${header}.${body}`).digest();
  return { token: `${header}.${body}.${b64url(sig)}`, expiresAt: exp * 1000 };
}
/** True only for a valid, unexpired admin-mode token issued for `email`. */
export function verifyAdminMode(req: Request, email: string): boolean {
  const s = secret(); const token = req.headers.get("x-admin-token") || "";
  if (!s || !token) return false;
  const parts = token.split("."); if (parts.length !== 3) return false;
  const [header, body, sig] = parts;
  const expected = createHmac("sha256", s).update(`${header}.${body}`).digest();
  let given: Buffer;
  try { given = Buffer.from(sig, "base64url"); } catch { return false; }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return false;
  try {
    const c = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return c.aud === "admin-mode" && c.sub === email.toLowerCase()
      && typeof c.exp === "number" && c.exp > Math.floor(Date.now() / 1000);
  } catch { return false; }
}
