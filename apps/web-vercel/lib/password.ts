import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

/** Password hashing for mobile-signup host accounts (no Supabase user).
 *  scrypt with per-password salt; format scrypt$N$r$p$saltB64$hashB64.
 *  Email-signup accounts keep their password in Supabase Auth instead. */
const N = 16384, R = 8, P = 1, KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEYLEN, { N, r: R, p: P });
  return ["scrypt", N, R, P, salt.toString("base64"), hash.toString("base64")].join("$");
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  try {
    const [, n, r, p, saltB64, hashB64] = parts;
    const expected = Buffer.from(hashB64, "base64");
    const actual = scryptSync(password, Buffer.from(saltB64, "base64"), expected.length, {
      N: Number(n), r: Number(r), p: Number(p),
    });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch { return false; }
}

/** Tiny in-memory rate limiter (best-effort per serverless instance). */
const buckets = new Map<string, { count: number; resetAt: number }>();
export function rateLimited(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (buckets.size > 5000) for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
  const b = buckets.get(key);
  if (!b || b.resetAt < now) { buckets.set(key, { count: 1, resetAt: now + windowMs }); return false; }
  b.count += 1;
  return b.count > limit;
}
/** Vercel sets x-real-ip to the true client IP; the first x-forwarded-for
 *  entry is client-controlled, so use x-real-ip / the last XFF hop. */
export const clientIp = (req: Request) =>
  req.headers.get("x-real-ip")?.trim() ||
  (req.headers.get("x-forwarded-for") || "").split(",").pop()?.trim() || "unknown";
