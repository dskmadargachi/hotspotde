# Hotspot De — Web portal

Next.js (App Router, TypeScript, Tailwind) frontend + server route handlers for
**portal.hotspotde.in**. Deploying on **Cloudflare Workers** via the
`@opennextjs/cloudflare` adapter; Vercel remains a working fallback
(`npm run build` is unchanged) until Cloudflare is verified live.

## Routes
| Route | What |
|---|---|
| `/` | Landing page (packs, how it works, host pitch) |
| `/login?session=<uuid>` | Guest captive portal: EN/Hindi/Bengali, WhatsApp OTP via edge API, pack selection, mock UPI checkout, `POST /nds/approve` |
| `/host` | Host dashboard: Supabase Auth login, live router status (Supabase Realtime on `routers`), anonymised guests, 50% earnings, payouts, sharing/speed/hours controls, Gemini assistant widget |
| `GET /api/host/summary` | Neon-backed summary (Supabase JWT verified); clearly-marked demo JSON when unconfigured |
| `POST /api/host/settings` | Persist sharing/speed/hours to Neon `hosts` |
| `POST /api/ai/host-assistant` | Gemini `gemini-2.5-flash` Hinglish/English assistant (key server-side only) |
| `POST /api/email/payout-receipt` | Resend payout receipts / router-offline alerts from `payouts@hotspotde.in`; requires `x-email-secret` header |
| `POST /api/payments/razorpay-webhook` | Razorpay webhook, HMAC-SHA256 verified, updates Neon `payments`/`guest_sessions` |

## Guest flow contract (edge worker, `api.hotspotde.in`)
1. `POST /api/otp/request {phone, sessionId}` → OTP sent on WhatsApp by Baileys service.
2. `POST /api/otp/verify {phone, code, sessionId}` → `{guestToken}`.
3. `POST /nds/approve {sessionId, packId, paymentRef}` with `Authorization: Bearer <guestToken>`
   → worker queues `rhid` in KV for OpenWrt `authmon`; RFC 8908 `/captive-api` flips to connected.

Packs (data-based, 30 Mbps): `trial10` ₹0/10 min · `gb1` ₹5/1 GB · `gb2` ₹10/2 GB · `gb3` ₹15/3 GB (24 h validity) · `gb10` ₹45/10 GB (7 days, 10% off). Host share 50%.

## Local dev
```bash
cp .env.example .env.local   # fill values; set NEXT_PUBLIC_DEMO_MODE=true to click through without the edge API
npm install
npm run dev                  # http://localhost:3000/login?session=demo
npm run build                # production build check
```

## Deploy (Cloudflare Workers, via Workers Builds from GitHub)
Worker name: `hotspotde-portal` (see `wrangler.jsonc`). In Cloudflare dashboard
→ Workers & Pages → Create → Workers → Import a repository
(`dskmadargachi/hotspotde`), then set:

| Setting | Value |
|---|---|
| Root directory | `apps/web-vercel` |
| Build command | `npm run build:cf` |
| Deploy command | `npx wrangler deploy` |
| Node.js version | 22 (or newer; wrangler 4 requires ≥ 22.19) |

Environment variables — set **every** name below in two places:
1. **Build variables** (Workers Builds settings): at minimum all `NEXT_PUBLIC_*`
   (Next.js inlines them into the browser bundle at build time). Setting all
   names here too is harmless and keeps builds identical to Vercel.
2. **Runtime variables/secrets** (Worker → Settings → Variables and secrets):
   all names; mark the server-only ones as **Secret** (encrypted).

| Name | Kind |
|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | public — edge API base, e.g. `https://hotspotde-api.rajesh-b8a.workers.dev` |
| `NEXT_PUBLIC_SUPABASE_URL` | public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public |
| `NEXT_PUBLIC_SUPABASE_PROXY_URL` | public, optional |
| `NEXT_PUBLIC_ADMIN_EMAILS` | public |
| `DATABASE_URL` | secret (Neon pooled connection string) |
| `SUPABASE_SERVICE_ROLE_KEY` | secret |
| `ADMIN_EMAILS` | secret |
| `ADMIN_MODE_SECRET` | secret |
| `GUEST_JWT_SECRET` | secret — same value as the edge Worker's secret of this name |
| `HOST_SESSION_SECRET` | secret |
| `GEMINI_API_KEY` | secret |
| `GEMINI_MODEL` | plain var, e.g. `gemini-3.5-flash-lite` |
| `RESEND_API_KEY` | secret |
| `RESEND_FROM` | plain var |
| `EMAIL_WEBHOOK_SECRET` | secret |
| `RAZORPAY_WEBHOOK_SECRET` | secret |

Local Workers-runtime check: `cp .dev.vars.example .dev.vars` (fill values),
then `npm run preview`. `npm run deploy` deploys directly with wrangler
(needs `wrangler login`); normal path is Workers Builds on git push.

After the first Cloudflare deploy, before switching traffic:
- Add the new `*.workers.dev` portal URL (and later `portal.hotspotde.in`) to
  Supabase Auth → URL Configuration (Site URL + Redirect URLs).
- Add the new portal origin to the edge Worker's CORS allowlist
  (`apps/edge-worker`) — currently it allows the Vercel origin.
- Keep the Vercel deployment running until the Cloudflare URL passes the same
  checks (guest OTP, host login, admin, chatbot).

Notes: no ISR is used, so the OpenNext cache is the read-only static-assets
cache (`open-next.config.ts`) — no R2 bucket needed. `node:crypto`
(`scryptSync`, HMAC, `timingSafeEqual`) runs via `nodejs_compat`.

## Deploy (Vercel free tier, fallback)
1. Import the monorepo in Vercel, set **Root Directory** to `apps/web-vercel`.
2. Add every variable from `.env.example` in Project → Settings → Environment Variables
   (`NEXT_PUBLIC_*` are browser-visible; the rest stay server-only — never prefix secrets with `NEXT_PUBLIC_`).
3. Add domain `portal.hotspotde.in` (CNAME to Vercel) in Project → Domains.
4. Supabase: enable Realtime replication on the `routers` table; point
   `NEXT_PUBLIC_SUPABASE_PROXY_URL=https://auth.hotspotde.in` at the Cloudflare Worker proxy
   so auth/realtime survive Indian ISP DNS blocks of `*.supabase.co`.
5. Resend: verify the `hotspotde.in` domain (SPF/DKIM DNS records) before sending from `payouts@hotspotde.in`.

## Razorpay (going live)
The checkout currently creates a mock UPI reference. To go live: create a Razorpay order
server-side (amount in paise, `notes.sessionId` = captive session), open Razorpay Checkout
with `NEXT_PUBLIC_RAZORPAY_KEY_ID`, and only call `/nds/approve` after payment confirmation —
the webhook above (set its URL + secret in Razorpay Dashboard, event `payment.captured`)
marks the session paid in Neon as the source of truth.

## Notes
- No secrets in this repo: only `.env.example` placeholders.
- Host dashboard never shows raw guest phone numbers — anonymised `guest-xxxx` IDs only.
- Demo fallbacks are explicit (`demo: true` / DEMO badges) and only when unconfigured or
  `NEXT_PUBLIC_DEMO_MODE=true`.
