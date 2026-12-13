# Hotspot De — Edge Worker (`apps/edge-worker`)

Cloudflare Worker (Hono + TypeScript) serving **`api.hotspotde.in`**, plus a
Supabase proxy on **`auth.hotspotde.in`**. Runs entirely on free tiers:
Workers, KV, R2, Workers AI, Neon serverless Postgres.

## Routes

| Method & path | Purpose |
|---|---|
| `GET /health` | Liveness check |
| `GET /captive-api?session=<uuid>` | RFC 8908 captive portal JSON (`application/captive+json`): `captive`, `user-portal-url`, `venue-info-url`, `can-extend-session`, `seconds-remaining` when approved |
| `GET /nds/auth?fas=...` | openNDS FAS Level 3 entry: decrypts payload, stores session in KV, 302 → `https://portal.hotspotde.in/login?session=<uuid>` |
| `POST /nds/auth` | openNDS `authmon` polling: returns queued approval lines, deletes consumed keys. Empty queue → empty `200 text/plain` |
| `POST /api/otp/request` | `{phone, sessionId?}` → validates Indian mobile, rate-limits (3 / 10 min / phone), stores SHA-256( phone:code:pepper ) in Neon `otp_codes` (5-min expiry), sends WhatsApp OTP via Baileys service |
| `POST /api/otp/verify` | `{phone, code, sessionId?}` → checks hash/expiry/attempts (max 5), marks used, returns HS256 guest JWT (30 min, `sub = sha256(phone)`) |
| `POST /nds/approve` | Bearer guest JWT + `{sessionId, packId, paymentRef}` → writes `guest_sessions` row, queues `rhid` in KV for authmon, marks KV session approved, writes R2 compliance log, returns `{ok, secondsRemaining}` |
| `POST /api/ai/translate` | `{text, targetLang: hi\|bn\|mr\|en, sourceLang?}` → Workers AI `@cf/meta/m2m100-1.2b`; on failure echoes source text with `ok:false` |
| `auth.hotspotde.in/*` | Proxied verbatim to `SUPABASE_URL` (avoids Indian ISP DNS blocks of `*.supabase.co`) |

Packs (data-based, 30 Mbps all): `trial10` (₹0, 10 min), `gb1` (₹5, 1 GB, 24 h validity), `gb2` (₹10, 2 GB, 24 h), `gb3` (₹15, 3 GB, 24 h), `gb10` (₹45, 10 GB, 7 days, 10% off ₹50). Host share default 50% (per-host `revenue_share_pct`).
Paid packs require a `paymentRef` (UPI/Razorpay reference; webhook
verification is expected to happen before/regardless — see TODOs).

authmon line format:
`<rhid> <timeoutSec> <uploadKbps> <downloadKbps> <uploadQuotaKB> <downloadQuotaKB>`
(quotas `0` = unlimited).

## Setup

```bash
cd apps/edge-worker
npm install
npx wrangler kv namespace create SESSIONS      # paste id + preview_id into wrangler.toml
npx wrangler r2 bucket create hotspotde-logs
# R2 lifecycle: expire logs/ after 365 days (PM-WANI 1-year retention)
npx wrangler secret put DATABASE_URL
npx wrangler secret put FAS_KEY
npx wrangler secret put WA_API_SECRET
npx wrangler secret put GUEST_JWT_SECRET
npx wrangler secret put OTP_PEPPER
# optional: npx wrangler secret put AUTHMON_SECRET
npm run dev        # local
npm run deploy     # production (custom domains api./auth.hotspotde.in)
```

Set `SUPABASE_URL` in `wrangler.toml` `[vars]` to your project URL, and point
the web app's Supabase client at `https://auth.hotspotde.in`.

For local dev, copy `.dev.vars.example` to `.dev.vars` and fill it in.

## Assumptions (openNDS FAS Level 3)

openNDS FAS variants differ by firmware/config, so this Worker accepts both
common wire formats and documents the choices:

1. **Payload**: `GET /nds/auth?fas=<base64(iv[16] || ciphertext)>`, or
   `?fas=<base64 ciphertext>&iv=<base64|hex iv>`. AES-256-CBC with PKCS#7
   padding, decrypted via Web Crypto.
2. **Plaintext** is a querystring containing at least `hid`, plus
   `gatewayname` / `gatewaymac` / `clientmac` / `clientip` when the router
   sends them (keys matched case-insensitively).
3. **`FAS_KEY` secret** is the 32-byte AES key as base64 or 64-char hex.
   If it is neither, it is treated as an openNDS-style faskey passphrase and
   SHA-256-derived to 32 bytes.
4. **`rhid = sha256hex(hid + FAS_KEY)`** using the raw secret string, per the
   openNDS spec (`rhid` is what authmon lines carry back to the router).
5. **Gateway identity** for the KV queue is `gatewayname`, else
   `gatewaymac`, else `"default"`. authmon polls may identify themselves via
   `?gateway=`, `x-gateway` header, or a form/JSON body
   (`gateway`/`gatewayname`/`gatewaymac`); if a named gateway's queue is
   empty, the `default` queue is drained as a fallback.
6. **Dev mode**: `ALLOW_PLAIN_FAS=true` additionally accepts unencrypted
   `?hid=...&gatewayname=...` for local testing. **Never enable in production.**
   Similarly `EXPOSE_OTP_IN_DEV=true` returns the OTP in the response and
   tolerates a missing/failing WhatsApp service — local only.

If your router firmware sends a different FAS variant (e.g. hex-encoded
payload, or IV appended instead of prepended), adjust `src/nds.ts`
(`decryptFas`) — it is intentionally isolated.

## Database schema expected (Neon)

This Worker relies on these columns (see `database/neon-schema.sql`):

```sql
otp_codes(id uuid pk, phone_e164 text, code_hash text, session_id text,
          expires_at timestamptz, attempts int default 0,
          used_at timestamptz, created_at timestamptz default now())
guest_sessions(id uuid pk, portal_session_id text unique, host_id uuid, router_id uuid,
               gateway_id text, phone_hash text, client_mac_hash text, rhid text,
               pack_id text, payment_ref text, amount_paise int, host_share_paise int,
               status text, started_at timestamptz, expires_at timestamptz,
               created_at timestamptz default now())
routers(id uuid pk, host_id uuid, gateway_id text unique, status text, ...)
```

If `DATABASE_URL` is unset (local dev only), OTP hashes fall back to KV and
guest-session rows are skipped (`dbWritten:false` in the approve response).
Production must always set it. If the DB is configured but the insert fails,
`/nds/approve` returns `502` and does **not** queue router approval.

## Privacy & compliance

- Raw phone numbers are never stored in KV, R2, or the guest JWT — only
  `sha256(phone)`. (Neon `otp_codes.phone_e164` holds the number briefly for OTP
  lookup; purge expired rows regularly.)
- R2 compliance logs at `logs/YYYY/MM/DD/<sessionId>.json` contain hashed
  phone, pack, amount, payment ref, gateway, client MAC/IP, timestamps.
  PM-WANI/DoT rules require **1-year retention** — set an R2 lifecycle rule
  to expire after 365 days.
- CORS is restricted to the portal origin (`PORTAL_URL`); security headers
  are set on every response; OTPs are never returned in API responses
  (except explicit dev mode).

## Security notes / TODOs before real money

- **Payment verification**: `/nds/approve` currently trusts a non-empty
  `paymentRef` for paid packs (mock/Razorpay-ready). Verify the Razorpay
  payment/webhook signature server-side before approving in production.
- **authmon auth**: queue draining is unauthenticated by default (openNDS
  authmon limitation). Set `AUTHMON_SECRET` + `x-authmon-secret` header if
  your router setup can send it, and/or restrict by gateway name.
- **Free-trial abuse**: `trial10` can be re-claimed per session; add a
  per-phone/per-MAC daily cap in Neon if abuse appears.
- OTP rate limiting uses KV counters (not atomic) — best-effort, fine at
  community scale.
