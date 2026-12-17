import { Hono } from "hono";
import { cors } from "hono/cors";
import { sha256Hex, signGuestJwt, timingSafeEqual, verifyGuestJwt } from "./crypto";
import { guestSessions, hostStateForGateway, insertGuestSession, isGuestBlocked, livePacks, routerConfig, trialUsedRecently } from "./db";
import { writeComplianceLog } from "./logging";
import {
  computeRhid, decryptFas, drainQueue, gatewayOf, getSession, parseAuthmonGateway,
  putSession, queueApproval, type FasParams,
} from "./nds";
import { createAndSendOtp, isOtpIpRateLimited, isOtpRateLimited, normalizeIndianPhone, recordOtpIpSent, recordOtpSent, verifyOtp } from "./otp";
import { LEGACY_PACK_LABELS, PACKS, type Env, type SessionRecord } from "./types";

const app = new Hono<{ Bindings: Env }>();

const portalUrl = (env: Env) => (env.PORTAL_URL ?? "https://portal.hotspotde.in").replace(/\/$/, "");

// --- Security headers on every response ---
app.use("*", async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "no-referrer");
  c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  c.header("Cache-Control", "no-store");
});

// --- CORS: portal origin only (localhost allowed only in plain-FAS dev mode) ---
app.use("*", async (c, next) => {
  const allowed = [new URL(portalUrl(c.env)).origin, "https://hotspotde.vercel.app", "https://hotspotde-portal.rajesh-b8a.workers.dev"];
  if (c.env.ALLOW_PLAIN_FAS === "true") allowed.push("http://localhost:3000");
  return cors({
    origin: (origin) => (allowed.includes(origin) ? origin : null),
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["content-type", "authorization"],
    maxAge: 86400,
  })(c, next);
});

app.onError((err, c) => {
  console.error("unhandled", err);
  return c.json({ error: "internal_error" }, 500);
});
app.notFound((c) => c.json({ error: "not_found" }, 404));

app.get("/", (c) => c.json({ service: "hotspotde-api", ok: true }));
app.get("/health", (c) => c.json({ ok: true, service: "hotspotde-api", time: new Date().toISOString() }));

// --- Public pack catalogue: data-based packs, 30 Mbps on all ---
app.get("/api/packs", async (c) => c.json({
  ok: true,
  packs: Object.values(await livePacks(c.env)).map((p) => ({
    id: p.id, label: p.label, priceInr: p.amountInr,
    dataBytes: p.dataBytes, dataGb: p.dataBytes ? p.dataBytes / (1024 ** 3) : null,
    validitySec: p.timeoutSec, speedMbps: Math.round(p.downloadKbps / 1024),
  })),
}));

// --- RFC 8908 Captive Portal API ---
app.get("/captive-api", async (c) => {
  const sessionId = c.req.query("session");
  const session = sessionId ? await getSession(c.env, sessionId) : null;
  const now = Date.now();
  const approved = !!session && session.status === "approved" && !!session.expiresAt
    && new Date(session.expiresAt).getTime() > now;
  const body: Record<string, unknown> = {
    captive: !approved,
    "user-portal-url": `${portalUrl(c.env)}/login${sessionId ? `?session=${encodeURIComponent(sessionId)}` : ""}`,
    "venue-info-url": c.env.VENUE_INFO_URL ?? portalUrl(c.env),
    "can-extend-session": true,
  };
  if (approved && session?.expiresAt) {
    body["seconds-remaining"] = Math.max(0, Math.floor((new Date(session.expiresAt).getTime() - now) / 1000));
  }
  return c.json(body, 200, { "Content-Type": "application/captive+json" });
});

// --- openNDS FAS Level 3 entry point ---
app.get("/nds/auth", async (c) => {
  let params: FasParams;
  const fas = c.req.query("fas");
  try {
    if (fas) {
      params = await decryptFas(c.env, fas, c.req.query("iv") ?? null);
    } else if (c.env.ALLOW_PLAIN_FAS === "true" && c.req.query("hid")) {
      // LOCAL DEV ONLY: plain query params, no encryption. Never enable in prod.
      params = {
        hid: c.req.query("hid")!,
        gatewayname: c.req.query("gatewayname"),
        gatewaymac: c.req.query("gatewaymac"),
        clientmac: c.req.query("clientmac"),
        clientip: c.req.query("clientip"),
      };
    } else {
      return c.json({ error: "missing_fas_payload" }, 400);
    }
  } catch (err) {
    console.error("fas decrypt failed", err);
    return c.json({ error: "invalid_fas_payload" }, 400);
  }

  const sessionId = crypto.randomUUID();
  const session: SessionRecord = {
    sessionId,
    hid: params.hid,
    rhid: await computeRhid(c.env, params.hid),
    gateway: gatewayOf(params),
    gatewayMac: params.gatewaymac,
    clientMac: params.clientmac,
    clientIp: params.clientip,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  await putSession(c.env, session, 3600);
  return c.redirect(`${portalUrl(c.env)}/login?session=${sessionId}`, 302);
});

// --- openNDS authmon polling: router pulls queued approvals ---
app.post("/nds/auth", async (c) => {
  // Fail closed: without the secret anyone could drain queued approvals.
  if (!c.env.AUTHMON_SECRET) return c.text("", 503);
  if (!timingSafeEqual(c.req.header("x-authmon-secret") ?? "", c.env.AUTHMON_SECRET)) return c.text("", 401);
  const gateway = await parseAuthmonGateway(c.req.raw);
  const lines = await drainQueue(c.env, gateway);
  return c.text(lines.length ? lines.join("\n") + "\n" : "", 200);
});

// --- Router config check-in (DNS filtering + settings auto-apply) ---
// Router polls this (e.g. every minute); when `version` changes it applies
// the new DNS/host config. Auth: same shared secret as authmon when set.
app.get("/api/router/config", async (c) => {
  if (!c.env.AUTHMON_SECRET) return c.json({ error: "server_misconfigured" }, 503);
  if (!timingSafeEqual(c.req.header("x-authmon-secret") ?? "", c.env.AUTHMON_SECRET))
    return c.json({ error: "unauthorized" }, 401);
  const gateway = c.req.query("gateway") ?? "";
  if (!gateway) return c.json({ error: "gateway_required" }, 400);
  const appliedRaw = Number(c.req.query("appliedVersion"));
  const applied = Number.isFinite(appliedRaw) && appliedRaw > 0 ? appliedRaw : null;
  try {
    const cfg = await routerConfig(c.env, gateway, applied);
    if (!cfg) return c.json({ error: "server_misconfigured" }, 503);
    return c.json({ ok: true, ...cfg });
  } catch (err) {
    console.error("router config failed", err);
    return c.json({ error: "db_error" }, 502);
  }
});

// --- OTP request ---
app.post("/api/otp/request", async (c) => {
  const body = await c.req.json().catch(() => null) as { phone?: unknown; sessionId?: unknown } | null;
  const phone = normalizeIndianPhone(body?.phone);
  if (!phone) return c.json({ error: "invalid_phone", message: "Enter a valid 10-digit Indian mobile number." }, 400);
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId : null;
  const otpIp = c.req.header("cf-connecting-ip") ?? "unknown";
  if (await isOtpIpRateLimited(c.env, otpIp)) {
    return c.json({ error: "rate_limited", message: "Too many OTP requests. Please wait and try again." }, 429);
  }
  if (await isOtpRateLimited(c.env, phone)) {
    return c.json({ error: "rate_limited", message: "Too many OTPs. Please wait 1 minute and try again." }, 429);
  }
  try {
    const { devOtp } = await createAndSendOtp(c.env, phone, sessionId);
    // Only a successful send consumes the 1-minute slot.
    await recordOtpSent(c.env, phone);
    await recordOtpIpSent(c.env, otpIp);
    return c.json({ ok: true, expiresInSec: 300, ...(devOtp ? { devOtp } : {}) });
  } catch (err) {
    console.error("otp send failed", err);
    return c.json({ error: "otp_send_failed", message: "Could not send OTP on WhatsApp. Please retry." }, 502);
  }
});

// --- OTP verify -> guest JWT (sub = sha256(phone), raw phone never in token) ---
app.post("/api/otp/verify", async (c) => {
  const body = await c.req.json().catch(() => null) as { phone?: unknown; code?: unknown; sessionId?: unknown } | null;
  const phone = normalizeIndianPhone(body?.phone);
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!phone || !/^\d{6}$/.test(code)) return c.json({ error: "invalid_request" }, 400);
  if (!c.env.GUEST_JWT_SECRET) return c.json({ error: "server_misconfigured" }, 503);

  const result = await verifyOtp(c.env, phone, code);
  if (result !== "ok") {
    const status = result === "too_many_attempts" ? 429 : 401;
    const messages: Record<string, string> = {
      mismatch: "That OTP is wrong. Check the WhatsApp message and try again.",
      expired: "This OTP has expired. Request a new one.",
      not_found: "No OTP found for this number. Request a new OTP first.",
      too_many_attempts: "Too many wrong attempts. Wait a minute, then request a new OTP.",
    };
    return c.json({ error: `otp_${result}`, message: messages[result] }, status);
  }
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId : undefined;
  const phoneHash = await sha256Hex(phone);
  if (await isGuestBlocked(c.env, phoneHash).catch(() => false)) {
    return c.json({ error: "guest_blocked", message: "This number cannot use Hotspot De. Contact support." }, 403);
  }
  if (sessionId) {
    const session = await getSession(c.env, sessionId);
    if (session && session.status === "pending") {
      await putSession(c.env, { ...session, status: "otp_verified", phoneHash }, 3600);
    }
  }
  const token = await signGuestJwt(c.env.GUEST_JWT_SECRET, { sub: phoneHash, sessionId });
  return c.json({ ok: true, token, expiresInSec: 30 * 60 });
});

// --- Host mobile-OTP verify -> short-lived phone-proof token ---
// Same WhatsApp OTP store/rate limits as guest login. The web app verifies
// this token with the shared GUEST_JWT_SECRET and creates/finds the host
// account; the OTP itself never reaches the web app.
app.post("/api/host/otp/verify", async (c) => {
  const body = await c.req.json().catch(() => null) as { phone?: unknown; code?: unknown } | null;
  const phone = normalizeIndianPhone(body?.phone);
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!phone || !/^\d{6}$/.test(code)) return c.json({ error: "invalid_request" }, 400);
  if (!c.env.GUEST_JWT_SECRET) return c.json({ error: "server_misconfigured" }, 503);
  const result = await verifyOtp(c.env, phone, code);
  if (result !== "ok") {
    const status = result === "too_many_attempts" ? 429 : 401;
    const messages: Record<string, string> = {
      mismatch: "That OTP is wrong. Check the WhatsApp message and try again.",
      expired: "This OTP has expired. Request a new one.",
      not_found: "No OTP found for this number. Request a new OTP first.",
      too_many_attempts: "Too many wrong attempts. Wait a minute, then request a new OTP.",
    };
    return c.json({ error: `otp_${result}`, message: messages[result] }, status);
  }
  const phoneHash = await sha256Hex(phone);
  const phoneToken = await signGuestJwt(
    c.env.GUEST_JWT_SECRET,
    { sub: phoneHash, purpose: "host-phone", phone },
    10 * 60,
  );
  return c.json({ ok: true, phoneToken, expiresInSec: 10 * 60 });
});

// --- Approve session after pack selection / UPI payment ---
app.post("/nds/approve", async (c) => {
  const auth = c.req.header("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!c.env.GUEST_JWT_SECRET || !token) return c.json({ error: "unauthorized" }, 401);
  const claims = await verifyGuestJwt(c.env.GUEST_JWT_SECRET, token);
  if (!claims) return c.json({ error: "unauthorized" }, 401);

  let blocked: boolean;
  try { blocked = await isGuestBlocked(c.env, claims.sub); }
  catch { return c.json({ error: "db_error", message: "Please retry in a moment." }, 502); }
  if (blocked) {
    return c.json({ error: "guest_blocked", message: "This number cannot use Hotspot De." }, 403);
  }
  const body = await c.req.json().catch(() => null) as
    { sessionId?: unknown; packId?: unknown; paymentRef?: unknown } | null;
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId : "";
  const catalogue = await livePacks(c.env);
  const pack = typeof body?.packId === "string" ? catalogue[body.packId] : undefined;
  const paymentRef = typeof body?.paymentRef === "string" ? body.paymentRef : null;
  if (!sessionId || !pack) return c.json({ error: "invalid_request", packs: Object.keys(PACKS) }, 400);
  // The guest token must have been issued for this exact hotspot session —
  // a token from a portal-only OTP login (no router session) can't approve.
  if (!claims.sessionId) return c.json({ error: "session_not_found", message: "Connect to the Hotspot De Wi-Fi first, then log in." }, 403);
  if (claims.sessionId !== sessionId) return c.json({ error: "session_mismatch" }, 403);
  if (pack.amountInr > 0 && !paymentRef) {
    return c.json({ error: "payment_required", message: "Paid packs require a paymentRef (UPI/Razorpay)." }, 402);
  }

  const session = await getSession(c.env, sessionId);
  if (!session) return c.json({ error: "session_not_found", message: "Connect to the Hotspot De Wi-Fi and try again." }, 404);
  if (session.status === "approved" && session.expiresAt && new Date(session.expiresAt).getTime() > Date.now()) {
    // Idempotent: already approved — don't extend time or double-record payment.
    return c.json({ ok: true, packId: session.packId ?? pack.id,
      secondsRemaining: Math.floor((new Date(session.expiresAt).getTime() - Date.now()) / 1000),
      expiresAt: session.expiresAt, alreadyApproved: true });
  }
  if (session.phoneHash && session.phoneHash !== claims.sub) {
    return c.json({ error: "session_mismatch", message: "This session belongs to a different login. Reconnect to the Hotspot De Wi-Fi and try again." }, 403);
  }
  const hostState = await hostStateForGateway(c.env, session.gateway).catch(() => null);
  if (hostState && (hostState.suspended || !hostState.sharingEnabled)) {
    return c.json({ error: "host_unavailable", message: "This Wi-Fi is not available right now." }, 403);
  }
  if (pack.id === "trial10" && await trialUsedRecently(c.env, claims.sub).catch(() => true)) {
    return c.json({ error: "trial_used", message: "Free trial already used today. Please choose a pack." }, 429);
  }
  if (session.status !== "otp_verified") {
    return c.json({ error: "session_not_verified", message: "Verify your OTP first, then choose a pack." }, 403);
  }

  const startedAt = new Date();
  const expiresAt = new Date(startedAt.getTime() + pack.timeoutSec * 1000);

  let dbWritten = false;
  try {
    dbWritten = await insertGuestSession(c.env, {
      sessionId, phoneHash: claims.sub, packId: pack.id, paymentRef,
      gateway: session.gateway, clientMac: session.clientMac ?? null,
      clientIp: session.clientIp ?? null, rhid: session.rhid, amountInr: pack.amountInr, expiresAt,
      dataLimitBytes: pack.dataBytes, speedKbps: pack.downloadKbps,
    });
  } catch (err) {
    console.error("guest_sessions insert failed", err);
    return c.json({ error: "db_error" }, 502);
  }

  await queueApproval(c.env, session.gateway, {
    rhid: session.rhid, sessionId, timeoutSec: pack.timeoutSec,
    uploadKbps: pack.uploadKbps, downloadKbps: pack.downloadKbps,
    uploadQuotaKB: pack.uploadQuotaKB, downloadQuotaKB: pack.downloadQuotaKB,
    queuedAt: startedAt.toISOString(),
  });
  await putSession(c.env, {
    ...session, status: "approved", phoneHash: claims.sub,
    packId: pack.id, expiresAt: expiresAt.toISOString(),
  }, pack.timeoutSec + 3600);

  const logged = await writeComplianceLog(c.env, {
    sessionId, phoneHash: claims.sub, packId: pack.id, amountInr: pack.amountInr,
    paymentRef, gateway: session.gateway, gatewayMac: session.gatewayMac,
    clientMac: session.clientMac, clientIp: session.clientIp,
    startedAt: startedAt.toISOString(), expiresAt: expiresAt.toISOString(),
  });

  return c.json({
    ok: true, packId: pack.id, secondsRemaining: pack.timeoutSec,
    dataBytes: pack.dataBytes, speedMbps: Math.round(pack.downloadKbps / 1024),
    expiresAt: expiresAt.toISOString(), dbWritten, complianceLogged: logged,
  });
});

// --- Guest summary: the logged-in guest's OWN real packs/usage ---
// Identity comes only from the guest JWT (sub = sha256(phone)); there is
// no way to ask for someone else's data. Returns an explicit empty state
// (current: null, recent: []) when the guest has never bought a pack.
app.get("/api/guest/summary", async (c) => {
  const auth = c.req.header("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!c.env.GUEST_JWT_SECRET || !token) return c.json({ error: "unauthorized" }, 401);
  const claims = await verifyGuestJwt(c.env.GUEST_JWT_SECRET, token);
  if (!claims) return c.json({ error: "unauthorized" }, 401);

  let rows;
  try {
    rows = await guestSessions(c.env, claims.sub);
  } catch (err) {
    console.error("guest summary query failed", err);
    return c.json({ error: "db_error" }, 502);
  }
  if (rows === null) return c.json({ error: "server_misconfigured" }, 503);

  const now = Date.now();
  const shape = (r: (typeof rows)[number]) => {
    const pack = PACKS[r.pack_id];
    const expiresMs = r.expires_at ? new Date(r.expires_at).getTime() : null;
    const bytesUsed = Number(r.bytes_up) + Number(r.bytes_down);
    const dataLimitBytes = r.data_limit_bytes !== null ? Number(r.data_limit_bytes) : pack?.dataBytes ?? null;
    const active = (r.status === "approved" || r.status === "active")
      && expiresMs !== null && expiresMs > now
      && (dataLimitBytes === null || bytesUsed < dataLimitBytes);
    return {
      packId: r.pack_id,
      packLabel: pack?.label ?? LEGACY_PACK_LABELS[r.pack_id] ?? r.pack_id,
      amountInr: r.amount_paise / 100,
      status: active ? "active" : r.status === "approved" || r.status === "active" ? "expired" : r.status,
      startedAt: r.started_at,
      expiresAt: r.expires_at,
      secondsRemaining: active && expiresMs ? Math.floor((expiresMs - now) / 1000) : 0,
      durationSec: pack?.timeoutSec ?? null,
      downloadKbps: r.speed_kbps ?? pack?.downloadKbps ?? null,
      dataLimitBytes,
      bytesLeft: dataLimitBytes === null ? null : Math.max(0, dataLimitBytes - bytesUsed),
      // Real counters; the router/authmon must populate these — until then
      // they stay 0 rather than showing invented usage.
      bytesUsed,
      location: r.location_label ?? r.router_name ?? null,
      paid: r.amount_paise > 0 && !!r.payment_ref,
      createdAt: r.created_at,
    };
  };
  const sessions = rows.map(shape);
  const current = sessions.find((s) => s.status === "active") ?? null;

  const dayMs = 24 * 60 * 60 * 1000;
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const start = now - (13 - i) * dayMs;
    const day = sessions.filter((s) => {
      const t = new Date(s.startedAt ?? s.createdAt).getTime();
      return t >= start && t < start + dayMs;
    });
    return {
      date: new Date(start).toISOString().slice(0, 10),
      sessions: day.length,
      bytesUsed: day.reduce((a, s) => a + s.bytesUsed, 0),
    };
  });
  const last30 = sessions.filter((s) => new Date(s.startedAt ?? s.createdAt).getTime() >= now - 30 * dayMs);
  return c.json({
    ok: true,
    current,
    recent: sessions.slice(0, 10),
    last14,
    totals30: {
      sessions: last30.length,
      bytesUsed: last30.reduce((a, s) => a + s.bytesUsed, 0),
      spentInr: last30.reduce((a, s) => a + s.amountInr, 0),
      minutes: last30.reduce((a, s) => a + Math.round((s.durationSec ?? 0) / 60), 0),
    },
  });
});

// --- Workers AI translation (Hindi / Bengali / Marathi / English) ---
const LANGS = new Set(["hi", "bn", "mr", "en"]);
const translateHits = new Map<string, number[]>();
app.post("/api/ai/translate", async (c) => {
  const ip = c.req.header("cf-connecting-ip") ?? "unknown";
  const nowMs = Date.now();
  const hits = (translateHits.get(ip) ?? []).filter((t) => nowMs - t < 60_000);
  if (hits.length >= 30) return c.json({ error: "rate_limited", message: "Too many requests. Wait a minute." }, 429);
  hits.push(nowMs); translateHits.set(ip, hits);
  if (translateHits.size > 5000) translateHits.clear();
  const body = await c.req.json().catch(() => null) as
    { text?: unknown; targetLang?: unknown; sourceLang?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.slice(0, 500) : "";
  const targetLang = typeof body?.targetLang === "string" ? body.targetLang : "";
  const sourceLang = typeof body?.sourceLang === "string" && LANGS.has(body.sourceLang) ? body.sourceLang : "en";
  if (!text || !LANGS.has(targetLang)) {
    return c.json({ error: "invalid_request", message: "Provide text and targetLang: hi|bn|mr|en" }, 400);
  }
  if (sourceLang === targetLang) return c.json({ ok: true, translatedText: text, targetLang });
  try {
    const result = await c.env.AI.run("@cf/meta/m2m100-1.2b", {
      text, source_lang: sourceLang, target_lang: targetLang,
    }) as { translated_text?: string };
    if (!result.translated_text) throw new Error("empty translation");
    return c.json({ ok: true, translatedText: result.translated_text, targetLang });
  } catch (err) {
    console.error("translate failed", err);
    // Fallback: echo the source text so the portal UI never breaks.
    return c.json({ ok: false, translatedText: text, targetLang, error: "translation_unavailable" });
  }
});

// --- Supabase auth proxy (auth.hotspotde.in) ---
// Some Indian ISPs block *.supabase.co DNS; routing auth through our own
// domain on Cloudflare avoids that. Path, query, headers and body preserved.
async function proxySupabase(request: Request, env: Env): Promise<Response> {
  if (!env.SUPABASE_URL || env.SUPABASE_URL.includes("REPLACE_WITH")) {
    return Response.json({ error: "supabase_proxy_not_configured" }, { status: 503 });
  }
  const incoming = new URL(request.url);
  const target = new URL(env.SUPABASE_URL);
  target.pathname = incoming.pathname;
  target.search = incoming.search;
  const headers = new Headers(request.headers);
  headers.delete("host");
  return fetch(target.toString(), {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
    redirect: "manual",
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (new URL(request.url).hostname === "auth.hotspotde.in") {
      return proxySupabase(request, env);
    }
    return app.fetch(request, env, ctx);
  },
};
