import type { GuestJwtClaims } from "./types";

const enc = new TextEncoder();
const dec = new TextDecoder();

export function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().replace(/^0x/, "");
  if (!/^[0-9a-fA-F]+$/.test(clean) || clean.length % 2 !== 0) throw new Error("invalid hex");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function base64ToBytes(b64: string): Uint8Array {
  const norm = b64.trim().replace(/-/g, "+").replace(/_/g, "/").replace(/\s/g, "");
  const padded = norm + "=".repeat((4 - (norm.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function base64UrlEncode(data: Uint8Array | string): string {
  const bytes = typeof data === "string" ? enc.encode(data) : data;
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(input));
  return bytesToHex(new Uint8Array(digest));
}

/** Constant-time string comparison (for hashes / secrets). */
export function timingSafeEqual(a: string, b: string): boolean {
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

export function generateOtp(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1_000_000).padStart(6, "0");
}

/**
 * Resolve the AES-256 key bytes from the FAS_KEY secret.
 * Accepts a 32-byte key encoded as 64-char hex or base64.
 * Any other string is treated as an openNDS-style faskey passphrase and
 * SHA-256-derived to 32 bytes (documented fallback, see README).
 */
export async function fasKeyBytes(fasKey: string): Promise<Uint8Array> {
  const v = fasKey.trim();
  if (/^[0-9a-fA-F]{64}$/.test(v)) return hexToBytes(v);
  try {
    const decoded = base64ToBytes(v);
    if (decoded.length === 32) return decoded;
  } catch { /* fall through to passphrase derivation */ }
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(v)));
}

/** AES-256-CBC decrypt (openNDS FAS Level 3) via Web Crypto. PKCS#7 unpadding is built in. */
export async function aes256CbcDecrypt(
  keyBytes: Uint8Array,
  iv: Uint8Array,
  ciphertext: Uint8Array,
): Promise<string> {
  const key = await crypto.subtle.importKey("raw", keyBytes as BufferSource, "AES-CBC", false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({ name: "AES-CBC", iv: iv as BufferSource }, key, ciphertext as BufferSource);
  return dec.decode(plain);
}

// --- Guest JWT (HS256, Web Crypto) ---

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function signGuestJwt(secret: string, claims: Omit<GuestJwtClaims, "iat" | "exp">, ttlSec = 30 * 60): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64UrlEncode(JSON.stringify({ ...claims, iat: now, exp: now + ttlSec }));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(`${header}.${payload}`));
  return `${header}.${payload}.${base64UrlEncode(new Uint8Array(sig))}`;
}

export async function verifyGuestJwt(secret: string, token: string): Promise<GuestJwtClaims | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;
  let ok = false;
  try {
    ok = await crypto.subtle.verify(
      "HMAC", await hmacKey(secret), base64ToBytes(sig) as BufferSource, enc.encode(`${header}.${payload}`),
    );
  } catch { return null; }
  if (!ok) return null;
  try {
    const claims = JSON.parse(dec.decode(base64ToBytes(payload))) as GuestJwtClaims;
    if (!claims.sub || !claims.exp || claims.exp < Math.floor(Date.now() / 1000)) return null;
    // Purpose-bound tokens (e.g. host phone-proof) are NOT guest logins.
    if ((claims as { purpose?: string }).purpose) return null;
    return claims;
  } catch { return null; }
}
