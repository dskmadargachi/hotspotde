import { createHmac, timingSafeEqual } from "node:crypto";

/** Server-only HS256 tokens for host (owner) accounts.
 *
 * Two token kinds, both fail closed when their secret is unset:
 * - phone-proof token: issued by the Cloudflare Worker after a WhatsApp
 *   OTP verify (POST /api/host/otp/verify), signed with GUEST_JWT_SECRET.
 *   The SAME secret value must exist in Cloudflare (Worker secret) and in
 *   Vercel env as GUEST_JWT_SECRET, otherwise mobile host login is off.
 * - host session token: issued by this app after mobile signup/login,
 *   signed with HOST_SESSION_SECRET (Vercel env only, long random string).
 *   Sent by the client as `x-host-token` to host APIs.
 * Neither token is ever logged. */

const b64url = (buf: Buffer | string) =>
  Buffer.from(buf).toString("base64url");

function sign(payload: Record<string, unknown>, secret: string): string {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac("sha256", secret).update(`${header}.${body}`).digest();
  return `${header}.${body}.${b64url(sig)}`;
}

function verify(token: string, secret: string): Record<string, unknown> | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = createHmac("sha256", secret).update(`${header}.${body}`).digest();
  let given: Buffer;
  try { given = Buffer.from(sig, "base64url"); } catch { return null; }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Record<string, unknown>;
    if (typeof claims.exp !== "number" || claims.exp < Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch { return null; }
}

export type HostSessionClaims = { hostId: string; phone: string; name: string };

export function hostSessionConfigured(): boolean {
  return Boolean(process.env.HOST_SESSION_SECRET);
}
export function phoneProofConfigured(): boolean {
  return Boolean(process.env.GUEST_JWT_SECRET);
}

/** 30-day host session for a mobile-OTP host login. Null if unconfigured. */
export function signHostSession(claims: HostSessionClaims): string | null {
  const secret = process.env.HOST_SESSION_SECRET;
  if (!secret) return null;
  const now = Math.floor(Date.now() / 1000);
  return sign({ aud: "host-session", sub: claims.hostId, phone: claims.phone, name: claims.name, iat: now, exp: now + 30 * 24 * 3600 }, secret);
}

export function verifyHostSession(req: Request): HostSessionClaims | null {
  const secret = process.env.HOST_SESSION_SECRET;
  const token = req.headers.get("x-host-token") || "";
  if (!secret || !token) return null;
  const claims = verify(token, secret);
  if (!claims || claims.aud !== "host-session" || typeof claims.sub !== "string") return null;
  return {
    hostId: claims.sub,
    phone: typeof claims.phone === "string" ? claims.phone : "",
    name: typeof claims.name === "string" ? claims.name : "",
  };
}

/** Verify the Worker's short-lived phone-proof token. Returns the verified
 *  10-digit phone, or null (bad/expired token or secret unset). */
export function verifyPhoneProof(token: string): string | null {
  const secret = process.env.GUEST_JWT_SECRET;
  if (!secret || !token) return null;
  const claims = verify(token, secret);
  if (!claims || claims.purpose !== "host-phone") return null;
  const phone = typeof claims.phone === "string" ? claims.phone : "";
  return /^[6-9]\d{9}$/.test(phone) ? phone : null;
}
