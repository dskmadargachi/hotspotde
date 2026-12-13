export interface Env {
  // Bindings
  SESSIONS: KVNamespace;
  LOGS?: R2Bucket; // absent until R2 is enabled
  AI: Ai;
  // Vars (wrangler.toml [vars])
  PORTAL_URL?: string;
  VENUE_INFO_URL?: string;
  WA_SERVICE_URL?: string;
  SUPABASE_URL?: string;
  ALLOW_PLAIN_FAS?: string; // "true" only for local testing
  EXPOSE_OTP_IN_DEV?: string; // "true" only for local testing
  // Secrets (wrangler secret put)
  DATABASE_URL?: string;
  FAS_KEY?: string;
  WA_API_SECRET?: string;
  GUEST_JWT_SECRET?: string;
  OTP_PEPPER?: string;
  AUTHMON_SECRET?: string;
}

export type SessionStatus = "pending" | "otp_verified" | "approved";

export interface SessionRecord {
  sessionId: string;
  hid: string;
  rhid: string;
  gateway: string; // gatewayname if present, else gatewaymac, else "default"
  gatewayMac?: string;
  clientMac?: string;
  clientIp?: string;
  status: SessionStatus;
  createdAt: string; // ISO
  phoneHash?: string; // sha256(phone) — raw phone is never stored in KV/R2
  packId?: string;
  expiresAt?: string; // ISO, set on approval
}

export interface QueueItem {
  rhid: string;
  sessionId: string;
  timeoutSec: number;
  uploadKbps: number;
  downloadKbps: number;
  uploadQuotaKB: number; // 0 = unlimited (openNDS convention)
  downloadQuotaKB: number;
  queuedAt: string;
}

export interface Pack {
  id: string;
  label: string;
  amountInr: number;
  /** Validity window in seconds (trial: strictly 10 minutes). */
  timeoutSec: number;
  /** Data quota in bytes; null = no data cap within the validity window. */
  dataBytes: number | null;
  uploadKbps: number;
  downloadKbps: number;
  uploadQuotaKB: number;
  downloadQuotaKB: number;
}

// Data-based packs (not time-based), 30 Mbps on every pack. Validity:
// 1-3 GB within 24 hours, 10 GB within 7 days, trial strictly 10 minutes.
const GB = 1024 * 1024 * 1024;
const SPEED_KBPS = 30 * 1024; // 30 Mbps
export const PACKS: Record<string, Pack> = {
  trial10: {
    id: "trial10", label: "Free trial · 10 min", amountInr: 0, timeoutSec: 10 * 60, dataBytes: null,
    uploadKbps: SPEED_KBPS, downloadKbps: SPEED_KBPS, uploadQuotaKB: 0, downloadQuotaKB: 0,
  },
  gb1: {
    id: "gb1", label: "1 GB · ₹5", amountInr: 5, timeoutSec: 24 * 60 * 60, dataBytes: 1 * GB,
    uploadKbps: SPEED_KBPS, downloadKbps: SPEED_KBPS, uploadQuotaKB: 1024 * 1024, downloadQuotaKB: 1024 * 1024,
  },
  gb2: {
    id: "gb2", label: "2 GB · ₹10", amountInr: 10, timeoutSec: 24 * 60 * 60, dataBytes: 2 * GB,
    uploadKbps: SPEED_KBPS, downloadKbps: SPEED_KBPS, uploadQuotaKB: 2 * 1024 * 1024, downloadQuotaKB: 2 * 1024 * 1024,
  },
  gb3: {
    id: "gb3", label: "3 GB · ₹15", amountInr: 15, timeoutSec: 24 * 60 * 60, dataBytes: 3 * GB,
    uploadKbps: SPEED_KBPS, downloadKbps: SPEED_KBPS, uploadQuotaKB: 3 * 1024 * 1024, downloadQuotaKB: 3 * 1024 * 1024,
  },
  gb10: {
    // 10% off: ₹50 -> ₹45.
    id: "gb10", label: "10 GB · ₹45", amountInr: 45, timeoutSec: 7 * 24 * 60 * 60, dataBytes: 10 * GB,
    uploadKbps: SPEED_KBPS, downloadKbps: SPEED_KBPS, uploadQuotaKB: 10 * 1024 * 1024, downloadQuotaKB: 10 * 1024 * 1024,
  },
};

/** Old time-based pack ids, kept only so historical session rows still
 *  display sensibly. Never offered for sale. */
export const LEGACY_PACK_LABELS: Record<string, string> = {
  free15: "Free trial (old)", hour5: "1 Hour · ₹5 (old)", day10: "1 Day · ₹10 (old)",
};

export interface GuestJwtClaims {
  sub: string; // sha256(phone)
  sessionId?: string;
  /** Host phone-proof tokens only: purpose + the verified phone itself,
   *  so the web app can create/find the host account. Short-lived. */
  purpose?: string;
  phone?: string;
  iat: number;
  exp: number;
}
