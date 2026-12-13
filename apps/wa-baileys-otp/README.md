# Hotspot De — WhatsApp OTP Service (`apps/wa-baileys-otp`)

Internal microservice that sends guest login OTPs over WhatsApp using
[`@whiskeysockets/baileys`](https://github.com/WhiskeySockets/Baileys) — a
lightweight WebSocket WhatsApp client. **No Puppeteer, no Chrome**, so it runs
happily on a small free/cheap VM, a home server, or a Raspberry Pi.

It is called **only** by the Cloudflare Worker (`apps/edge-worker`) and is
exposed **only** through a Cloudflare Tunnel at `wa-internal.hotspotde.in`.
Never expose this port directly to the internet.

```
Guest phone ──> portal.hotspotde.in ──> api.hotspotde.in (Worker)
                                            │  POST /send-otp
                                            │  x-api-secret: <shared secret>
                                            ▼
                              wa-internal.hotspotde.in (Cloudflare Tunnel)
                                            │
                                            ▼
                              this service ──> WhatsApp (dedicated number)
```

## ⚠️ Read this first: unofficial client, ban risk

Baileys is an **unofficial** WhatsApp client. Using it to send OTPs:

- **violates WhatsApp's Terms of Service** and the sending number can be
  **rate-limited or permanently banned**, especially with OTP-like traffic,
  identical message templates, or messages to numbers that never saved yours;
- has no SLA, no delivery receipts guarantee, and can break when WhatsApp
  changes its protocol.

Mitigations for the MVP: use a **dedicated number** (never a personal or
business-critical number), keep volumes low and human-paced, only message
guests who just requested an OTP, and never use it for marketing/bulk sends.

**For scale, migrate to the official
[WhatsApp Business Platform](https://developers.facebook.com/docs/whatsapp)**
(Cloud API + authentication message templates) or an Indian BSP. The
`POST /send-otp` contract here is deliberately small so the Worker only needs
a new upstream URL/secret when you switch.

## Setup

Requirements: Node.js ≥ 20.

```bash
cd apps/wa-baileys-otp
npm install
cp .env.example .env
# Edit .env: set API_SECRET to a long random value (openssl rand -hex 32).
# The same value must be configured as a secret on the Cloudflare Worker.
npm run dev        # tsx watch, for development
# or production:
npm run build && npm start
```

### Environment

| Variable     | Default       | Description                                                        |
| ------------ | ------------- | ------------------------------------------------------------------ |
| `PORT`       | `3002`        | Port to listen on (tunnel origin only).                            |
| `API_SECRET` | — (required)  | Shared secret; callers send it as the `x-api-secret` header.       |
| `AUTH_DIR`   | `./auth_info` | Baileys session directory (`useMultiFileAuthState`). Keep private. |
| `LOG_LEVEL`  | `info`        | pino level: `fatal`…`trace`. OTPs/full numbers are never logged.   |

## Pairing WhatsApp (QR code)

On first run (empty `AUTH_DIR`) the service prints a QR code in the terminal:

1. On the phone with the **dedicated Hotspot De number**, open
   **WhatsApp → Settings → Linked devices → Link a device**.
2. Scan the QR code in the terminal.
3. The session is saved in `AUTH_DIR`; restarts reconnect automatically
   (exponential-backoff reconnect on drops).

If the session is ever logged out (`logged_out` in `/health`), stop the
service, delete the contents of `AUTH_DIR`, restart, and scan again.
Treat `AUTH_DIR` like a password: `chmod 700`, never commit it, back it up
only to encrypted storage.

## API

### `GET /health` — no auth, no sensitive data

```json
{ "ok": true, "whatsappConnected": true, "whatsappState": "open", "uptime": 1234 }
```

`whatsappState` is one of `disconnected | connecting | open | logged_out`.

### `POST /send-otp` — requires `x-api-secret`

```bash
curl -X POST https://wa-internal.hotspotde.in/send-otp \
  -H 'content-type: application/json' \
  -H 'x-api-secret: <API_SECRET>' \
  -d '{"phone": "9876543210", "otp": "123456"}'
# → { "ok": true, "messageId": "..." }
```

- `phone`: 10-digit Indian mobile, optionally `0`- or `91`-prefixed
  (normalized to `91XXXXXXXXXX@s.whatsapp.net`).
- `otp`: 4–8 digits. If `message` is omitted, the service sends exactly:

  ```
  *Hotspot De Wi-Fi*
  Your login OTP is *123456*. Valid for 5 minutes.
  ```

- `message` (optional, ≤ 1000 chars): send this text instead of the OTP template.
- Responses: `401` bad/missing secret · `400` invalid input/phone ·
  `422` number not on WhatsApp · `503` WhatsApp not connected (Worker should
  retry/fall back) · `502` send failed · `429` rate limited (120 req/min).

## Expose via Cloudflare Tunnel

Install [`cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/),
then:

```bash
cloudflared tunnel login
cloudflared tunnel create hotspotde-wa
cloudflared tunnel route dns hotspotde-wa wa-internal.hotspotde.in
```

`~/.cloudflared/config.yml`:

```yaml
tunnel: <TUNNEL_ID>
credentials-file: /home/<user>/.cloudflared/<TUNNEL_ID>.json

ingress:
  - hostname: wa-internal.hotspotde.in
    service: http://localhost:3002
  - service: http_status:404
```

```bash
cloudflared tunnel run hotspotde-wa
# Optional but recommended: add a Cloudflare Access policy / WAF rule so
# only the Worker can reach wa-internal.hotspotde.in, on top of x-api-secret.
```

## Run on Android / Termux (current production setup)

The service runs on a spare Android phone in Termux, exposed through an
ngrok static-domain tunnel to port 3002. Use the auto-restart loop so a
crash never leaves OTPs down until someone notices:

```bash
cd ~/hotspotde && git pull
cd apps/wa-baileys-otp
npm install        # only when dependencies changed
npm run build
bash start-termux.sh
```

`start-termux.sh` takes a wake-lock and restarts `npm start` 5 seconds
after any exit. Keep the ngrok tunnel running in a second Termux session,
keep the phone charged, and exempt Termux from battery optimisation.
Verify with the tunnel `/health` URL — expect
`"whatsappConnected":true`.

## Run it permanently

### Docker

```bash
docker build -t hotspotde-wa-otp .
docker run -d --name hotspotde-wa-otp --restart unless-stopped \
  --env-file .env \
  -e AUTH_DIR=/app/auth_info \
  -v hotspotde-wa-auth:/app/auth_info \
  -p 127.0.0.1:3002:3002 \
  hotspotde-wa-otp
docker logs -f hotspotde-wa-otp   # scan the QR code here on first run
```

Binding to `127.0.0.1` keeps the service reachable only by `cloudflared`
on the same host.

### systemd

```ini
# /etc/systemd/system/hotspotde-wa-otp.service
[Unit]
Description=Hotspot De WhatsApp OTP service
After=network-online.target

[Service]
WorkingDirectory=/opt/hotspotde/apps/wa-baileys-otp
EnvironmentFile=/opt/hotspotde/apps/wa-baileys-otp/.env
ExecStart=/usr/bin/node dist/index.js
Restart=always
RestartSec=5
User=hotspotde
# The QR code only appears in the journal on first pairing:
#   journalctl -u hotspotde-wa-otp -f

[Install]
WantedBy=multi-user.target
```

Run `npm run build` first, then `systemctl enable --now hotspotde-wa-otp`.
Do the same for `cloudflared` (`cloudflared service install`).

### pm2 (alternative)

```bash
npm run build
pm2 start dist/index.js --name hotspotde-wa-otp
pm2 save && pm2 startup
pm2 logs hotspotde-wa-otp   # scan the QR code here on first run
```

## Security notes

- `x-api-secret` is compared in constant time; rotate it by updating `.env`
  and the Worker secret together.
- OTPs and full phone numbers are never logged (numbers are masked).
- Rate limiting here is a global abuse ceiling; per-guest/per-number OTP
  throttling and expiry live in the Worker + Neon.
- Keep the host patched and `AUTH_DIR` private — whoever holds that session
  can send WhatsApp messages as the dedicated number.
