# Hotspot De — Deployment Checklist

Work top to bottom. Tick each box only after verifying it. Never paste secrets
into chat, GitHub, or this file — store them in a password manager and enter
them only into each service's own dashboard/CLI.

## Step 0 — Accounts & hardware
- [ ] Domain `hotspotde.in` owned, DNS manageable
- [ ] Cloudflare account (free), domain added as a zone, nameservers switched
- [ ] GitHub account
- [ ] Vercel account (sign in with GitHub)
- [ ] Neon account (free)
- [ ] Supabase account (free)
- [x] Resend account (free) + API key 'hotspotde' created 2026-12-13 (key dialog left open in browser tab; domain verify pending domain purchase)
- [x] Google AI Studio API key 'hotspotde' created 2026-12-13 (free tier, Default Gemini Project; verify gemini-2.5-flash availability at deploy test — AI Studio picker only listed variants)
- [ ] Always-on machine for WhatsApp OTP service (old laptop / mini-PC / free VM)
- [ ] Dedicated WhatsApp number for OTP sending (not your personal number)
- [ ] OpenWrt-capable router for the first host site

## Step 1 — Code to GitHub
- [x] Create repo `hotspotde` (created public, github.com/dskmadargachi/hotspotde)
- [ ] Push this monorepo — BLOCKED 2026-12-12: Muse GitHub App push returns 403 despite read/write installation on the repo; push manually from a computer or retry later
- [ ] Confirm no `.env` files were committed (only `.env.example`)

## Step 2 — Neon database
- [x] Create project hotspotde (AWS Asia Pacific 1 Singapore, Postgres 18, db hotspotde) — done 2026-12-13
- [x] Run `database/neon-schema.sql` in Neon SQL editor — verified 6 tables + host_earnings_daily view
- [ ] Save pooled `DATABASE_URL` in password manager

## Step 3 — Supabase (host auth + realtime)
- [x] Create project hotspotde (Singapore ap-southeast-1, ref bxjdqopiotugqyxcbtzd), run `database/supabase-schema.sql` — done 2026-12-13
- [x] Project URL https://bxjdqopiotugqyxcbtzd.supabase.co (keys stay in Supabase dashboard)
- [x] Auth → URL config: site URL `https://portal.hotspotde.in`, redirect `https://portal.hotspotde.in/**`

## Step 4 — Cloudflare Worker (api + auth proxy)
- [x] KV namespace `hotspotde-sessions` created, ID in wrangler.toml — done 2026-12-13 (workers.dev: rajesh-b8a.workers.dev)
- [ ] R2 bucket `hotspotde-logs` — BLOCKED: Cloudflare requires a payment card on file to enable R2 (free tier, $0 due). User to add card, then create bucket + 1-year lifecycle
- [ ] Generate secrets locally: `openssl rand -hex 32` (each: FAS_KEY as 32-byte hex,
      WA_API_SECRET, GUEST_JWT_SECRET, OTP_PEPPER)
- [ ] `wrangler secret put` for DATABASE_URL, FAS_KEY, WA_API_SECRET, GUEST_JWT_SECRET, OTP_PEPPER
- [x] Set `SUPABASE_URL` var in wrangler.toml
- [ ] Deploy Worker (workers.dev staging until domain bought; routes commented in wrangler.toml)
- [ ] Verify: `https://api.hotspotde.in/health` and `https://api.hotspotde.in/captive-api` respond

## Step 5 — WhatsApp OTP service
- [ ] On always-on machine: clone repo, `cd apps/wa-baileys-otp`, `cp .env.example .env`
- [ ] Set `API_SECRET` = same value as Worker's `WA_API_SECRET`
- [ ] `npm i && npm run build && npm start`, scan QR with dedicated number
- [ ] Cloudflare Tunnel: `wa-internal.hotspotde.in` → `http://localhost:3002`
- [ ] Verify `https://wa-internal.hotspotde.in/health` shows whatsappConnected: true
- [ ] Make it survive reboot (systemd/pm2/Docker restart policy — see app README)

## Step 6 — Vercel portal
- [ ] Import GitHub repo, root directory `apps/web-vercel`
- [ ] Env vars from `apps/web-vercel/.env.example` (DATABASE_URL, Supabase keys,
      GEMINI_API_KEY, RESEND_API_KEY, NEXT_PUBLIC_* URLs)
- [ ] Add domain `portal.hotspotde.in` (CNAME in Cloudflare as Vercel instructs)
- [ ] Verify portal loads, `/login?session=test` renders, `/host` login works

## Step 7 — Resend email
- [ ] Verify domain `hotspotde.in` in Resend (add SPF/DKIM DNS records in Cloudflare)
- [ ] Send a test payout receipt

## Step 8 — End-to-end OTP test (no router yet)
- [ ] `POST https://api.hotspotde.in/api/otp/request` with your own number → WhatsApp OTP arrives
- [ ] Verify OTP via portal, choose Free pack, approve returns ok

## Step 9 — Router (first host)
- [ ] Flash OpenWrt, install openNDS, configure per `docs/openwrt-opennds.md`
      (gatewayname, faskey = FAS_KEY, FAS Level 3, authmon, walled garden)
- [ ] Insert host + router rows in Neon (gateway_id must match router)
- [ ] Join guest SSID on a phone → portal auto-opens → OTP → internet works
- [ ] Check session row in Neon + compliance log object in R2

## Step 10 — Before charging real money
- [ ] Razorpay account + order creation + payment verification before `/nds/approve`
- [ ] PM-WANI PDO/PDOA registration, DPDP privacy policy, terms, refund policy
- [ ] Host KYC + UPI payout process tested with a small real payout
- [ ] Move WhatsApp OTP to official WhatsApp Business Platform or DLT SMS at scale
