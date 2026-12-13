# Hotspot De — Web (Vercel)

Next.js (App Router, TypeScript, Tailwind) frontend + server route handlers for
**portal.hotspotde.in**. Free-tier friendly: deploy on Vercel Hobby.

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

## Deploy (Vercel free tier)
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
