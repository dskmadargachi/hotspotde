#!/data/data/com.termux/files/usr/bin/bash
# Hotspot De WhatsApp OTP service setup for a spare Android phone (Termux).
# Run from the repo root: bash docs/termux-wa-setup.sh
set -e
cd "$(dirname "$0")/../apps/wa-baileys-otp"

if [ ! -f .env ]; then
  echo "Ekta lomba secret baniye likho (eta Cloudflare Worker-e WA_API_SECRET hisebe bosate hobe):"
  read -r -p "API_SECRET: " SECRET
  echo "WhatsApp number-ta likho country code soho (jemon 919876543210), pairing code diye link hobe:"
  read -r -p "WA_PHONE: " PHONE
  printf 'PORT=3002\nAPI_SECRET=%s\nWA_PHONE=%s\n' "$SECRET" "$PHONE" > .env
  echo ".env banano holo. Secret-ta mone rekho / likhe rakho."
fi

npm install --allow-git=all
npm run build
echo ""
echo "Service shuru hocche. Terminal-e QR code asbe — spare phone-er WhatsApp diye"
echo "Settings > Linked devices > Link a device diye scan koro."
echo "Bondho korte Ctrl+C. Abar chalate: bash docs/termux-wa-setup.sh"
termux-wake-lock || true
npm start
