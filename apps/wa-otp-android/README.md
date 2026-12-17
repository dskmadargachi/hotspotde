# Hotspot De WhatsApp OTP — Android app (no Termux, no ngrok)

Replaces `apps/wa-baileys-otp` (Termux + ngrok tunnel) with a single Android
app for the spare phone. The app embeds Node.js (nodejs-mobile) and runs
Baileys inside a foreground service. It **polls the Cloudflare Worker
outbound over HTTPS** for OTP jobs, so nothing needs to reach into the
phone: no tunnel, no static domain, no port forwarding.

```
Guest portal ──POST /api/otp/request──▶ Cloudflare Worker
                                          │ enqueue job (D1, encrypted payload, 2-min expiry)
                                          │ wait ≤25s for ack
Android app  ──POST /api/wa/jobs/claim──▶ │  (poll every ~2.5s, x-api-secret)
             ◀── job {phone, message} ────┘
             ── Baileys sendMessage ──▶ WhatsApp ──▶ guest
             ──POST /api/wa/jobs/:id/ack─▶ Worker stores OTP hash, replies to portal
```

## Status: scaffold, not yet built or tested on a device

This folder is a design + code scaffold. It has **not** been compiled
(no Java/Android SDK on the dev VM) and **not** run on Rajesh's phone.
The first GitHub Actions build + on-device pairing/send test is the
spike that proves or kills this route (see "Known risks").

## Why this route

- **nodejs-mobile** embeds a Bionic `libnode.so` (Node **18.20.4**) in an
  ordinary APK; running it in a `specialUse` foreground service in its
  own process, restarted by a boot receiver, is a proven pattern for
  always-on Node on Android (see docs/ARCHITECTURE.md for sources).
- **Pure Kotlin shell, no React Native**: one screen (status, pairing
  code, phone + secret entry), one service, one JNI bridge. Less build
  surface than RN, smaller APK, no JS UI layer to keep alive.
- **Baileys pinned to legacy `6.7.24`** (exact pin): Baileys 7 is
  ESM-only and declares Node ≥20; the 6.7 line is the same code family
  already running in Termux today and includes the May 2026 critical
  advisory fix (≥6.7.22). Even 6.7.x *declares* `engines: node >=20`,
  so Node 18 runtime compatibility is the #1 thing the device spike
  must verify. If it fails, fallback is whatsmeow (Go) via gomobile —
  see ARCHITECTURE.md.

## Layout

- `android/` — Gradle project (Kotlin, minSdk 26, arm64-v8a only).
  - `MainActivity.kt` — status screen, pairing-code display, setup form
    (dedicated WhatsApp number, Worker URL, shared secret). Secret is
    stored in EncryptedSharedPreferences (Android Keystore-backed).
  - `OtpForegroundService.kt` — runs Node in process `:node`, extracts
    the bundled Node project on first run, writes `config.json`
    (private storage) for the Node side, persistent notification.
  - `BootReceiver.kt` — restarts the service after reboot.
  - `NodeBridge.kt` + `cpp/node-bridge.cpp` — JNI bridge to
    `node::Start()` in `libnode.so` (fetched at CI build time, not
    committed).
- `nodejs-project/` — the Baileys side, adapted from
  `apps/wa-baileys-otp/src` (same reconnect/backoff, LID handling,
  masked logging, pairing-code flow). No Express server: it polls.
- `worker-draft/` — **draft only, not deployed**: D1 schema + Worker
  endpoint code for the job queue, to be integrated into
  `apps/edge-worker` after review.
- `scripts/prepare-assets.sh` — CI/local prep: fetch `libnode.so` +
  Node headers from the `nodejs-mobile-react-native@18.20.4` npm
  package, `npm install` the Node project, zip it into app assets.
- Repo root `.github/workflows/wa-otp-android.yml` — manual/path-
  triggered debug APK build, uploads `app-debug.apk` artifact.

## Build (GitHub Actions, recommended)

1. Push this folder + the workflow file to GitHub.
2. GitHub → Actions → "WhatsApp OTP Android (debug APK)" → Run workflow.
3. Download the `wa-otp-debug-apk` artifact, unzip, get `app-debug.apk`.

Local build needs JDK 17, Android SDK + NDK + CMake, Node 20:
`bash scripts/prepare-assets.sh && cd android && ./gradlew assembleDebug`
(Gradle wrapper jar is not committed in this scaffold; CI generates it
via `gradle wrapper`, or run `gradle wrapper` once locally.)

## Install on the spare phone (for Rajesh, simple steps)

1. Copy `app-debug.apk` to the spare phone, tap it, allow
   "install unknown apps" for the file manager if asked.
2. Open **Hotspot De OTP**. Allow notifications.
3. Type the dedicated WhatsApp number (with 91), paste the shared
   secret (same value as Worker's `WA_API_SECRET` — never send it in
   chat), tap **Save & Start**.
4. A pairing code appears in the app. In WhatsApp on that number:
   Settings → Linked devices → Link a device → **Link with phone
   number instead** → type the code.
5. Status should turn "WhatsApp connected". Then set the app's battery
   usage to **Unrestricted** (Settings → Apps → Hotspot De OTP →
   Battery) and keep the phone charged and online.
6. Test: request an OTP from the portal; it should arrive on WhatsApp.

## Known risks (read before relying on this)

- **Unofficial WhatsApp**: Baileys is a reverse-engineered linked-device
  client. It can break when WhatsApp changes the protocol and the
  number can be restricted/banned. Dedicated number only, low volume,
  never the personal number. Long-term, migrate to the official
  WhatsApp Business Platform / DLT SMS before charging the public.
- **Node 18 vs Baileys engines ≥20**: declared engines say Node 20+;
  whether 6.7.24 actually runs on nodejs-mobile's Node 18.20.4 is
  unproven until the device spike. Polyfills may be needed.
- **Background kill**: OEM battery managers (Xiaomi/Samsung/etc.) may
  kill the foreground service despite the notification. Battery =
  Unrestricted + boot receiver mitigate, not eliminate.
- **APK size**: `libnode.so` alone is ~62 MB; expect a ~70–90 MB APK.
  arm64-v8a only — confirm the spare phone is 64-bit.
- **Debug signing**: CI builds a debug-signed APK (fine for one phone,
  sideloaded). Updates must keep the same signing key or Android will
  refuse to install over the old app (session/auth would be lost on
  uninstall). Generate a release keystore before real use.
- **Polling latency**: OTP delivery gains ~0–2.5s (poll interval) plus
  send time vs the old direct tunnel call. Portal shows "sending…"
  while the Worker waits for the ack (≤25s), then fails cleanly
  without burning the guest's rate-limit slot.
