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
  timeoutSec: number;
  uploadKbps: number;
  downloadKbps: number;
  uploadQuotaKB: number;
  downloadQuotaKB: number;
}

export const PACKS: Record<string, Pack> = {
  free15: {
    id: "free15", label: "Free 15-min trial", amountInr: 0, timeoutSec: 15 * 60,
    uploadKbps: 1024, downloadKbps: 2048, uploadQuotaKB: 0, downloadQuotaKB: 0,
  },
  hour5: {
    id: "hour5", label: "₹5 for 1 Hour", amountInr: 5, timeoutSec: 60 * 60,
    uploadKbps: 2048, downloadKbps: 5120, uploadQuotaKB: 0, downloadQuotaKB: 0,
  },
  day10: {
    id: "day10", label: "₹10 for 1 Day", amountInr: 10, timeoutSec: 24 * 60 * 60,
    uploadKbps: 2048, downloadKbps: 5120, uploadQuotaKB: 0, downloadQuotaKB: 0,
  },
};

export interface GuestJwtClaims {
  sub: string; // sha256(phone)
  sessionId?: string;
  iat: number;
  exp: number;
}
