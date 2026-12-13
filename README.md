# Hotspot De 📶 — `hotspotde.in`

Indian Community Wi-Fi Sharing & Monetization platform, designed to run **100% on free-tier services**.
Hosts share spare broadband via an OpenWrt router; guests log in through a captive portal with a
WhatsApp OTP, buy data packs (free 10-min trial · 1 GB ₹5 · 2 GB ₹10 · 3 GB ₹15 · 10 GB ₹45, all 30 Mbps) over UPI, and hosts earn a
**50% revenue share** paid to their UPI ID.

## Architecture

```
Guest phone ──Wi-Fi──▶ OpenWrt + openNDS ──FAS L3 (AES-256-CBC)──▶ Cloudflare Worker (api.hotspotde.in)
                            ▲ authmon poll (rhid queue in KV)              │  │
                            └──────────────────────────────────────────────┘  ├─▶ Neon Postgres (OTPs, sessions, UPI ledger)
Guest browser ───────────▶ Next.js portal (portal.hotspotde.in, Vercel) ─────┤  ├─▶ R2 (1-yr PM-WANI logs)
Host browser ────────────▶ Next.js /host (Supabase Auth + Realtime)          ├─▶ Workers AI (hi/bn/mr translate)
                                                                             └─▶ Baileys WhatsApp OTP (wa-internal.hotspotde.in via CF Tunnel)
Next.js server routes ───▶ Gemini gemini-2.5-flash (host assistant) · Resend (payout receipts) · Razorpay webhook
Supabase ────────────────▶ proxied at auth.hotspotde.in (avoids Indian ISP DNS blocks)
```

## Monorepo layout

```
apps/web-vercel/      Next.js App Router + Tailwind — captive portal /login (EN/हिन्दी/বাংলা), host dashboard /host
apps/edge-worker/     Cloudflare Worker (Hono) — /captive-api (RFC 8908), /nds/auth, /nds/approve, /api/otp/*, /api/ai/translate
apps/wa-baileys-otp/  Node + Express + @whiskeysockets/baileys — POST /send-otp (X-API-Secret), QR pairing, auto-reconnect
database/             neon-schema.sql (hosts, otp_codes, guest_sessions, payments, payouts, routers) · supabase-schema.sql
docs/                 deployment.md (free-tier setup order) · openwrt-opennds.md (router config)
```

## Guest flow
1. Guest joins SSID → openNDS FAS Level 3 redirects via Worker `GET /nds/auth` → `portal.hotspotde.in/login?session=<uuid>`.
2. Enters 10-digit mobile → Worker stores hashed OTP in Neon (5-min expiry) → Baileys sends WhatsApp OTP.
3. Verifies OTP → picks pack → UPI checkout (mock now, Razorpay webhook-ready).
4. Portal calls `POST /nds/approve` → Worker queues `rhid = sha256(hid + faskey)` in KV → router `authmon` poll grants access; RFC 8908 `/captive-api` flips to `captive: false`; session log written to R2.

## Quick start (local)
```bash
npm install
cp apps/web-vercel/.env.example apps/web-vercel/.env.local
cp apps/edge-worker/.dev.vars.example apps/edge-worker/.dev.vars
cp apps/wa-baileys-otp/.env.example apps/wa-baileys-otp/.env
psql "$DATABASE_URL" -f database/neon-schema.sql
npm run dev:wa       # scan QR with dedicated WhatsApp number
npm run dev:worker   # wrangler dev
npm run dev:web      # http://localhost:3000/login?session=demo
```
Full production setup: **[docs/deployment.md](docs/deployment.md)** · Router: **[docs/openwrt-opennds.md](docs/openwrt-opennds.md)**

## Honest caveats
- **Baileys is unofficial** — WhatsApp ban/ToS risk; dedicated number only, migrate to WhatsApp Business Platform / DLT SMS at scale.
- **PM-WANI/DPDP compliance** (PDO registration, 1-year logs, KYC) is a legal/ops process; code provides hooks, not licences. See deployment doc.
- Free tiers have real caps (Workers/KV daily limits, Vercel Hobby non-commercial terms, Supabase pausing) — fine to launch/pilot, budget to upgrade with revenue.
- No secrets in repo: every app ships `.env.example` only.
