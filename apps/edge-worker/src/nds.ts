import { aes256CbcDecrypt, base64ToBytes, fasKeyBytes, hexToBytes, sha256Hex } from "./crypto";
import type { Env, QueueItem, SessionRecord } from "./types";

export const sessionKey = (id: string) => `session:${id}`;
export const queuePrefix = (gateway: string) => `queue:${gateway}:`;
export const queueKey = (gateway: string, rhid: string) => `queue:${gateway}:${rhid}`;

export async function getSession(env: Env, sessionId: string): Promise<SessionRecord | null> {
  const raw = await env.SESSIONS.get(sessionKey(sessionId));
  if (!raw) return null;
  try { return JSON.parse(raw) as SessionRecord; } catch { return null; }
}

export async function putSession(env: Env, session: SessionRecord, ttlSec = 3600): Promise<void> {
  await env.SESSIONS.put(sessionKey(session.sessionId), JSON.stringify(session), { expirationTtl: ttlSec });
}

export interface FasParams {
  hid: string;
  gatewayname?: string;
  gatewaymac?: string;
  clientmac?: string;
  clientip?: string;
  [key: string]: string | undefined;
}

function parseQueryString(qs: string): FasParams {
  const params = new URLSearchParams(qs.startsWith("?") ? qs.slice(1) : qs);
  const out: Record<string, string> = {};
  params.forEach((v, k) => (out[k.toLowerCase()] = v));
  return out as FasParams;
}

/**
 * Decrypt an openNDS FAS Level 3 payload.
 * Supported wire formats (see README "Assumptions"):
 *   ?fas=<base64(iv[16] || ciphertext)>
 *   ?fas=<base64 ciphertext>&iv=<base64 or hex iv>
 * Plaintext is a querystring: hid=...&gatewayname=...&gatewaymac=...&clientmac=...&clientip=...
 */
export async function decryptFas(env: Env, fas: string, ivParam: string | null): Promise<FasParams> {
  if (!env.FAS_KEY) throw new Error("FAS_KEY secret is not configured");
  const keyBytes = await fasKeyBytes(env.FAS_KEY);
  let iv: Uint8Array;
  let ciphertext: Uint8Array;
  if (ivParam) {
    iv = /^[0-9a-fA-F]{32}$/.test(ivParam.trim()) ? hexToBytes(ivParam) : base64ToBytes(ivParam);
    ciphertext = base64ToBytes(fas);
  } else {
    const blob = base64ToBytes(fas);
    if (blob.length <= 16) throw new Error("FAS payload too short");
    iv = blob.slice(0, 16);
    ciphertext = blob.slice(16);
  }
  if (iv.length !== 16) throw new Error("FAS IV must be 16 bytes");
  const plaintext = await aes256CbcDecrypt(keyBytes, iv, ciphertext);
  const params = parseQueryString(plaintext.trim());
  if (!params.hid) throw new Error("FAS payload missing hid");
  return params;
}

/** rhid = sha256hex(hid + faskey), per openNDS FAS spec. faskey = raw FAS_KEY secret string. */
export async function computeRhid(env: Env, hid: string): Promise<string> {
  return sha256Hex(hid + (env.FAS_KEY ?? ""));
}

export function gatewayOf(params: FasParams): string {
  return params.gatewayname || params.gatewaymac || "default";
}

export async function queueApproval(env: Env, gateway: string, item: QueueItem): Promise<void> {
  // TTL slightly beyond the session so a slow-polling router still gets it.
  await env.SESSIONS.put(queueKey(gateway, item.rhid), JSON.stringify(item), {
    expirationTtl: Math.max(600, item.timeoutSec + 600),
  });
}

/**
 * Drain the authmon queue for a gateway. Returns openNDS authmon lines:
 * "<rhid> <timeoutSec> <uploadKbps> <downloadKbps> <uploadQuotaKB> <downloadQuotaKB>"
 * Consumed keys are deleted and their sessions marked approved (already set
 * at approve time; re-put here only to refresh TTL bookkeeping if present).
 */
export async function drainQueue(env: Env, gateway: string): Promise<string[]> {
  const lines: string[] = [];
  let cursor: string | undefined;
  const prefixes = gateway === "default" ? [queuePrefix("default")] : [queuePrefix(gateway), queuePrefix("default")];
  for (const prefix of prefixes) {
    cursor = undefined;
    do {
      const listed: KVNamespaceListResult<unknown> = await env.SESSIONS.list({ prefix, cursor });
      cursor = listed.list_complete ? undefined : listed.cursor;
      for (const key of listed.keys) {
        const raw = await env.SESSIONS.get(key.name);
        if (!raw) continue;
        let item: QueueItem;
        try { item = JSON.parse(raw) as QueueItem; } catch { await env.SESSIONS.delete(key.name); continue; }
        lines.push(
          `${item.rhid} ${item.timeoutSec} ${item.uploadKbps} ${item.downloadKbps} ${item.uploadQuotaKB} ${item.downloadQuotaKB}`,
        );
        await env.SESSIONS.delete(key.name);
      }
    } while (cursor);
    if (lines.length > 0) break; // don't also drain the default queue if gateway queue had items
  }
  return lines;
}

/** Extract gateway identifier from an authmon poll body (form, JSON, or plain text). */
export async function parseAuthmonGateway(req: Request): Promise<string> {
  const url = new URL(req.url);
  const fromQuery = url.searchParams.get("gateway") || url.searchParams.get("gatewayname") || url.searchParams.get("gatewaymac");
  if (fromQuery) return fromQuery;
  const fromHeader = req.headers.get("x-gateway") || req.headers.get("x-gatewayname");
  if (fromHeader) return fromHeader;
  const text = (await req.text().catch(() => "")).trim();
  if (!text) return "default";
  try {
    const json = JSON.parse(text) as Record<string, unknown>;
    const v = json.gateway ?? json.gatewayname ?? json.gatewaymac;
    if (typeof v === "string" && v) return v;
  } catch { /* not JSON */ }
  const form = new URLSearchParams(text);
  return form.get("gateway") || form.get("gatewayname") || form.get("gatewaymac") || "default";
}
