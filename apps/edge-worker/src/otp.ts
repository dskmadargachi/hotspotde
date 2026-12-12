import { generateOtp, sha256Hex, timingSafeEqual } from "./crypto";
import { bumpOtpAttempts, insertOtp, latestOtp, markOtpUsed } from "./db";
import type { Env } from "./types";

export const OTP_TTL_SEC = 300;
export const OTP_MAX_ATTEMPTS = 5;
const RATE_LIMIT_MAX = 3; // requests per phone per window
const RATE_LIMIT_WINDOW_SEC = 600;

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

/** Returns false when the phone has exceeded the OTP request rate limit. */
export async function checkOtpRateLimit(env: Env, phone: string): Promise<boolean> {
  const key = `otp-rl:${await sha256Hex(phone)}`;
  const raw = await env.SESSIONS.get(key);
  const count = raw ? parseInt(raw, 10) || 0 : 0;
  if (count >= RATE_LIMIT_MAX) return false;
  // Note: KV has no atomic increment; this is a best-effort limiter, which is
  // acceptable at community-hotspot scale. TTL resets on each request.
  await env.SESSIONS.put(key, String(count + 1), { expirationTtl: RATE_LIMIT_WINDOW_SEC });
  return true;
}

export async function createAndSendOtp(
  env: Env, phone: string, sessionId: string | null,
): Promise<{ devOtp?: string }> {
  const code = generateOtp();
  const expiresAt = new Date(Date.now() + OTP_TTL_SEC * 1000);
  await insertOtp(env, phone, await otpHash(env, phone, code), sessionId, expiresAt);

  const exposeDev = env.EXPOSE_OTP_IN_DEV === "true";
  if (!env.WA_SERVICE_URL) {
    if (exposeDev) return { devOtp: code };
    throw new Error("WA_SERVICE_URL is not configured");
  }
  const message = `*Hotspot De Wi-Fi*\nYour login OTP is *${code}*. Valid for 5 minutes.`;
  const res = await fetch(`${env.WA_SERVICE_URL.replace(/\/$/, "")}/send-otp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-API-Secret": env.WA_API_SECRET ?? "",
    },
    // Send phone + otp + message so the Baileys service can use whichever it expects.
    body: JSON.stringify({ phone, otp: code, message }),
  });
  if (!res.ok) {
    if (exposeDev) return { devOtp: code };
    throw new Error(`WhatsApp OTP service returned ${res.status}`);
  }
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
    await bumpOtpAttempts(env, phone, row);
    return row.attempts + 1 >= OTP_MAX_ATTEMPTS ? "too_many_attempts" : "mismatch";
  }
  await markOtpUsed(env, phone, row);
  return "ok";
}
