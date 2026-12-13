import { generateOtp, sha256Hex, timingSafeEqual } from "./crypto";
import { bumpOtpAttempts, insertOtp, latestOtp, markOtpUsed } from "./db";
import type { Env } from "./types";

export const OTP_TTL_SEC = 300;
export const OTP_MAX_ATTEMPTS = 5;
// Up to 3 OTPs per phone per minute (portal resend unlocks after 60s);
// beyond that the number is protected from spam / WhatsApp-ban risk.
const RATE_LIMIT_MAX = 3; // requests per phone per window
const RATE_LIMIT_WINDOW_SEC = 60;

/** Normalise to a bare 10-digit Indian mobile number, or null if invalid. */
export function normalizeIndianPhone(input: unknown): string | null {
  if (typeof input !== "string" && typeof input !== "number") return null;
  let digits = String(input).replace(/[\s\-()]/g, "");
  if (digits.startsWith("+91")) digits = digits.slice(3);
  else if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

async function otpHash(env: Env, phone: string, code: string): Promise<string> {
  return sha256Hex(`${phone}:${code}:${env.OTP_PEPPER ?? ""}`);
}

const rateLimitKey = async (phone: string) => `otp-rl3:${await sha256Hex(phone)}`;

/** True when the phone used its 3 OTPs inside the 1-minute window. Read-only:
 *  the slot is only consumed by recordOtpSent() after a successful send, so
 *  a failed WhatsApp delivery doesn't burn the user's minute. */
export async function isOtpRateLimited(env: Env, phone: string): Promise<boolean> {
  const raw = await env.SESSIONS.get(await rateLimitKey(phone));
  return (raw ? parseInt(raw, 10) || 0 : 0) >= RATE_LIMIT_MAX;
}

/** Count one sent OTP in the 1-minute window. Call only after the OTP was
 *  actually sent, so failed deliveries don't burn the user's allowance. */
export async function recordOtpSent(env: Env, phone: string): Promise<void> {
  // Note: KV has no atomic increment; this is a best-effort limiter, which is
  // acceptable at community-hotspot scale.
  const key = await rateLimitKey(phone);
  const raw = await env.SESSIONS.get(key);
  const count = (raw ? parseInt(raw, 10) || 0 : 0) + 1;
  await env.SESSIONS.put(key, String(count), {
    expirationTtl: RATE_LIMIT_WINDOW_SEC,
  });
}

export async function createAndSendOtp(
  env: Env, phone: string, sessionId: string | null,
): Promise<{ devOtp?: string }> {
  const code = generateOtp();
  const exposeDev = env.EXPOSE_OTP_IN_DEV === "true";
  if (!env.WA_SERVICE_URL) {
    if (!exposeDev) throw new Error("WA_SERVICE_URL is not configured");
  } else {
    const message = `*Hotspot De Wi-Fi*\nYour login OTP is *${code}*. Valid for 5 minutes.`;
    const res = await fetch(`${env.WA_SERVICE_URL.replace(/\/$/, "")}/send-otp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-API-Secret": env.WA_API_SECRET ?? "",
        // Skip ngrok's browser-warning interstitial if the tunnel is ngrok.
        "ngrok-skip-browser-warning": "true",
      },
      // Send phone + otp + message so the Baileys service can use whichever it expects.
      body: JSON.stringify({ phone, otp: code, message }),
      // A wedged tunnel must fail fast, not hang the guest's login.
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok && !exposeDev) {
      throw new Error(`WhatsApp OTP service returned ${res.status}`);
    }
  }
  // Store only after a successful send, so a failed delivery leaves no
  // orphan OTP row and doesn't consume the rate-limit slot (caller records it).
  const expiresAt = new Date(Date.now() + OTP_TTL_SEC * 1000);
  await insertOtp(env, phone, await otpHash(env, phone, code), sessionId, expiresAt);
  return exposeDev ? { devOtp: code } : {};
}

export type OtpVerifyResult = "ok" | "not_found" | "expired" | "too_many_attempts" | "mismatch";

export async function verifyOtp(env: Env, phone: string, code: string): Promise<OtpVerifyResult> {
  const row = await latestOtp(env, phone);
  if (!row || row.used_at) return "not_found";
  if (new Date(row.expires_at).getTime() < Date.now()) return "expired";
  if (row.attempts >= OTP_MAX_ATTEMPTS) return "too_many_attempts";
  const candidate = await otpHash(env, phone, code);
  if (!timingSafeEqual(candidate, row.code_hash)) {
    const attempts = await bumpOtpAttempts(env, phone, row);
    return attempts >= OTP_MAX_ATTEMPTS ? "too_many_attempts" : "mismatch";
  }
  return (await markOtpUsed(env, phone, row)) ? "ok" : "not_found";
}

/** Per-IP OTP cap (15/hour) so one client cannot spam many numbers and
 *  burn the WhatsApp sender's reputation. Best-effort KV counter. */
export async function isOtpIpRateLimited(env: Env, ip: string): Promise<boolean> {
  if (!ip || ip === "unknown") return false;
  const raw = await env.SESSIONS.get(`otp-ip:${ip}`);
  return (raw ? parseInt(raw, 10) || 0 : 0) >= 15;
}
export async function recordOtpIpSent(env: Env, ip: string): Promise<void> {
  if (!ip || ip === "unknown") return;
  const key = `otp-ip:${ip}`;
  const raw = await env.SESSIONS.get(key);
  await env.SESSIONS.put(key, String((raw ? parseInt(raw, 10) || 0 : 0) + 1), { expirationTtl: 3600 });
}
