#!/data/data/com.termux/files/usr/bin/bash
# Hotspot De WhatsApp OTP service — auto-restart loop for Termux.
# If the service ever exits (crash, Android kills it), restart after 5s.
# Stop with Ctrl+C (press twice if it is in the sleep between restarts).
cd "$(dirname "$0")" || exit 1
command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock
while true; do
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] starting wa-baileys-otp"
  npm start
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] service exited (code $?), restarting in 5s..."
  sleep 5
done
