import type { Env } from "./types";

export interface ComplianceLog {
  sessionId: string;
  phoneHash: string; // sha256(phone) — never the raw number
  packId: string;
  amountInr: number;
  paymentRef: string | null;
  gateway: string;
  gatewayMac?: string;
  clientMac?: string;
  clientIp?: string;
  startedAt: string; // ISO
  expiresAt: string; // ISO
}

/**
 * Write a PM-WANI compliance log to R2 at logs/YYYY/MM/DD/<sessionId>.json.
 * PM-WANI / DoT rules require session logs to be retained for 1 year —
 * configure an R2 lifecycle rule expiring objects after 365 days.
 * Logging failure must never block a guest who has already paid, so errors
 * are swallowed and reported via the boolean return.
 */
export async function writeComplianceLog(env: Env, log: ComplianceLog): Promise<boolean> {
  if (!env.LOGS) return false;
  const d = new Date(log.startedAt);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  try {
    await env.LOGS.put(`logs/${yyyy}/${mm}/${dd}/${log.sessionId}.json`, JSON.stringify(log), {
      httpMetadata: { contentType: "application/json" },
    });
    return true;
  } catch {
    return false;
  }
}
