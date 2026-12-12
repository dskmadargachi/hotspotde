# Hotspot De — Deployment (100% free tier)

| Piece | Service (free tier) | Domain |
|---|---|---|
| Captive portal + host dashboard | Vercel (Next.js) | `portal.hotspotde.in` |
| Edge API / router auth | Cloudflare Workers + KV + R2 + Workers AI | `api.hotspotde.in` |
| Supabase proxy (ISP DNS-block workaround) | Same Worker, host-routed | `auth.hotspotde.in` |
| WhatsApp OTP | Baileys on any always-on box + Cloudflare Tunnel | `wa-internal.hotspotde.in` |
| Database | Neon serverless Postgres | — |
| Auth + realtime router status | Supabase | via `auth.hotspotde.in` |
| AI assistant | Gemini API `gemini-2.5-flash` | server-side only |
| Email | Resend | from `payouts@hotspotde.in` |

## Order of setup
1. **Neon**: create project → run `database/neon-schema.sql` → copy `DATABASE_URL`.
2. **Supabase**: create project → run `database/supabase-schema.sql` → copy URL + anon key + service-role key. Add `https://portal.hotspotde.in` to Auth redirect URLs.
3. **Cloudflare**: add zone `hotspotde.in`.
   - `wrangler kv namespace create SESSIONS` → put id in `apps/edge-worker/wrangler.toml`.
   - `wrangler r2 bucket create hotspotde-logs` (set a 1-year+ lifecycle/retention policy for PM-WANI logs; do NOT auto-delete before 1 year).
   - Set secrets: `wrangler secret put DATABASE_URL | FAS_KEY | OTP_PEPPER | GUEST_JWT_SECRET | WA_API_SECRET | SUPABASE_URL | SUPABASE_SERVICE_ROLE_KEY`.
   - `npm run deploy --workspace=apps/edge-worker` (routes `api.` + `auth.`).
4. **WhatsApp OTP box**: any always-on machine (old laptop / mini-PC / free VM).
   `cd apps/wa-baileys-otp && cp .env.example .env` (set a long random `API_SECRET`, same value as Worker's `WA_API_SECRET`), `npm i && npm run build && npm start`, scan QR with a **dedicated** WhatsApp number. Then expose with Cloudflare Tunnel: `cloudflared tunnel create hotspotde-wa`, route `wa-internal.hotspotde.in` → `http://localhost:3002`, and protect it further with Cloudflare Access if possible. The Worker also sends `X-API-Secret`; never expose the port directly.
5. **Vercel**: import repo, root directory `apps/web-vercel`, set env vars from `apps/web-vercel/.env.example`, add domain `portal.hotspotde.in`.
6. **Resend**: verify `hotspotde.in` (SPF/DKIM DNS records), set `RESEND_API_KEY` in Vercel.
7. **Gemini**: create API key in Google AI Studio, set `GEMINI_API_KEY` in Vercel (server-only).
8. **Router**: flash OpenWrt + openNDS, see `docs/openwrt-opennds.md`.

## Free-tier limits to watch
- Workers free: 100k req/day; KV: 100k reads/day, 1k writes/day — authmon polling interval matters (use ≥10s). R2: 10 GB. Workers AI: daily neuron allowance.
- Vercel Hobby: non-commercial terms — move to Pro when revenue starts.
- Neon/Supabase free: storage + compute caps; Supabase free projects pause after inactivity.
- Baileys is an **unofficial** WhatsApp client: number-ban and ToS risk. Use a dedicated number, low volume, and plan migration to WhatsApp Business Platform (paid per conversation) or SMS OTP (DLT-registered) for scale/compliance.

## Compliance notes (not legal advice)
PM-WANI PDO/PDOA registration, lawful-intercept/log retention (1 year), user identification (OTP), and data-protection (DPDP Act) obligations apply before charging the public. Get counsel and complete DoT/PM-WANI onboarding; this codebase provides the technical hooks (OTP identity, R2 session logs, anonymised host views), not the licences.
