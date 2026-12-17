# Portal integration spec — "I'll share Wi-Fi" downloads the host app

Spec only. Do NOT edit apps/web-vercel from this task (Cloudflare
migration in progress by another agent). Parent/portal agent implements.

## APK hosting: GitHub Releases (chosen)

- Repo `dskmadargachi/hotspotde` is public; GitHub Actions builds APK
  and attaches to a Release, e.g. tag `host-android-v0.1.0`, asset
  `hotspotde-host.apk`. Free, no card, versioned, direct download URL:
  `https://github.com/dskmadargachi/hotspotde/releases/download/host-android-v0.1.0/hotspotde-host.apk`
- Alternatives rejected for now: Cloudflare R2 (blocked, needs payment
  card), Cloudflare Pages/Workers static asset (25 MiB file limit on
  Pages; APK with dependencies may exceed; also couples app releases to
  portal deploys). Revisit R2/custom domain `download.hotspotde.in`
  after domain purchase.
- Portal should link to a stable redirect we control, e.g.
  `/download/host-app` route -> 302 to current Release asset, so APK
  version bumps need no portal code change beyond the redirect target
  (or read latest release via GitHub API with caching).

## Portal UX changes

1. Landing "I'll share Wi-Fi" (both places: first screen + bottom
   Get started) and host login screen: add primary button
   "Download Host App (Android)" + secondary "Continue on web".
   Keep existing login-first flow for web; app download must not break
   strict role separation (guest nav unchanged, no host buttons for
   guests).
2. Download page/section (EN/বাংলা/हिन्दी): APK size, Android 8+
   (minSdk 26), install steps (download -> allow install from browser
   -> open -> log in), honest note: first time, hotspot name/password
   is set in phone Settings; keep phone plugged in while sharing.
3. Show version + release date; warn: only download from this page.

## Backend endpoints the app needs (Worker or portal API)

Existing: host password login (`/api/host/password-login`), host
summary (`/api/host/summary`). New (spec, not implemented here):

- `POST /api/host/device/register` — host token auth; body: device
  model, Android version, SSID. Returns device id. Marks host as
  "phone-host" (no router row needed; or create routers row with
  gateway_id `phone-<hostId>` — decide with schema owner).
- `POST /api/host/device/heartbeat` — every 60s while sharing:
  sharing on/off, battery %, guest count if known. Drives portal
  "host online" and alerts.
- `GET /api/host/device/alerts` — pack purchased / expiring / expired
  events for foreground-service notification (Mode A manual cutoff).
- Guest pack purchase must attribute to host even without router
  session: guest selects/scans host QR containing host id
  (portal URL `/?host=<id>`), replacing router-created session check
  for phone-hosts. Payment verification (Razorpay) still required
  before real money — unchanged blocker.

## Update path

App checks GitHub Releases latest tag on launch (or backend config
`host_app_latest_version`); if newer, show "Update available" ->
download new APK -> install over old (same signing key required).
Debug key from CI is fine for Rajesh's own testing; generate a proper
release keystore before giving APK to other hosts.
