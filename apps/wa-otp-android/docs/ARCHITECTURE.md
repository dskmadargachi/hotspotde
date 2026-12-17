# Architecture & route research (2026-12-17)

## Problem being solved

Current OTP chain: Cloudflare Worker → ngrok static domain → Termux
Node/Baileys on spare phone. Fragile points seen in practice: Termux
reinstall wiped ngrok + auth, sessions die, tunnel URL/config drift,
multi-step manual recovery Rajesh has to type. Goal: one installable
app, outbound-only networking, pairing code in-app, auto-restart.

## Options researched

### 1. nodejs-mobile + Baileys in a Kotlin app — CHOSEN (scaffold)
- nodejs-mobile embeds Node as a Bionic `libnode.so` in a normal APK;
  current release line is **18.20.4** (version = upstream Node version;
  pin exactly, no `^`/`~`). The React Native plugin is one consumer;
  the same prebuilt library can be driven from pure Kotlin via a small
  JNI bridge calling `node::Start()`.
- Proven always-on pattern: foreground service (Android 14+ type
  `specialUse`), Node in its **own process** (it can start only once
  per process; restart = kill that process), `BOOT_COMPLETED`
  receiver, `useLegacyPackaging = true` so the ~62 MB `libnode.so`
  extracts at install, `-DANDROID_STL=c++_shared` so
  `libc++_shared.so` is packaged, battery set to Unrestricted.
  Shipping apps use exactly this (e.g. SeekerClaw, CoMapeo core).
- Baileys: npm `latest` is now 7.x (ESM-only, `engines: node >=20`,
  preinstall enforces it); `legacy` tag is **6.7.24**, which includes
  the critical May 2026 advisory fix (GHSA-qvv5-jq5g-4cgg, fixed
  ≥6.7.22 / ≥7.0.0-rc12). 6.7.x also declares `engines >=20`, but
  engines is an install-time declaration; runtime use of Node-20-only
  APIs in the send path is the open question. Our existing Termux
  service runs 6.7.18 code, so the JS side is a port, not a rewrite.
  Mitigations: exact pin, `--ignore-scripts` install in CI (skips
  engine preinstall), small polyfill shim if the spike hits a missing
  API, avoid optional native deps (sharp/jimp not installed).
- Verdict: only route that literally runs Baileys in an APK. Risk is
  concentrated in one testable spike: does 6.7.24 pair + send on
  Node 18.20.4/arm64?

### 2. React Native + nodejs-mobile-react-native — rejected
Same Node 18 runtime and Baileys risk, plus RN build/version churn and
a JS UI runtime we don't need for a one-screen status app. The plugin
also overwrites `nodejs-assets/nodejs-project` on updates (auth state
must live elsewhere anyway). More moving parts, no benefit here.

### 3. Cobalt (Java/Kotlin WhatsApp library) — rejected
Actively developed, pairing-code + linked-device support, but current
Cobalt targets **Java 25** (older line Java 21) with JPMS modules and
native components downloaded at runtime. Android's runtime/desugar
does not support that; not Android-targeted. Pre-1.0 breaking changes.

### 4. Chaquopy (Python in Android) — rejected
Chaquopy itself is maintained and embeds CPython fine, but there is no
maintained Python Baileys-equivalent (WhatsApp Web multi-device) to run
in it; Python WhatsApp libs are mostly selenium/pywhatkit-style
automation of the real app — not viable headless in an APK.

### 5. whatsmeow (Go) via gomobile — FALLBACK if spike fails
Actively maintained (powers mautrix-whatsapp/Beeper), QR + pairing-code
(`PairPhone`), SQLite session store, and Go compiles to an Android AAR
via gomobile; real Android apps already embed whatsmeow this way.
Smaller and more native than embedded Node. Downside: not Baileys —
new Go code to write/maintain, session format differs (re-pair once).
If Baileys-on-Node-18 fails the spike, this is the realistic plan B,
and the polling/Worker design below is unchanged (only the sender
inside the app swaps).

### 6. Official WhatsApp Business Platform / DLT SMS — long-term
The only ToS-safe route; per-message cost in India, business
verification, template approval. Recommended before public charging;
out of scope for this free-tier replacement.

## Polling design (kills ngrok)

Outbound-only: the app polls the Worker; the Worker never dials the
phone. NAT, dynamic IP, tunnel accounts all become irrelevant.

### Storage: Cloudflare D1 (not KV, not Neon)
- KV is eventually consistent (list/get propagation can lag) — bad for
  a claim/ack queue where seconds matter.
- Neon works (SKIP LOCKED) but ~2.5s polling = ~35k queries/day keeps
  the free-tier compute awake and burns CU-hours.
- D1 (free tier, SQLite at the edge) gives strong-enough consistency
  for single-row claim updates, trivial volume at hotspot scale, and
  keeps the queue next to the Worker. New binding `OTP_DB`.

### Endpoints (draft code in ../worker-draft/)
All app-facing endpoints require header `x-api-secret` matching Worker
secret `WA_API_SECRET` (same secret as today; rotate it — it was
visible in an old screenshot — and enter the new value only in the app
and Cloudflare dashboard, never chat). Constant-time compare.

- `POST /api/wa/jobs/claim` — app polls every ~2.5s with
  `{deviceId, whatsappState, appVersion}`. Atomically claims the oldest
  unexpired pending job (lease 30s), returns it, or `204` if none.
  Also serves as heartbeat: Worker records last-seen + WhatsApp state
  so admin can see "OTP phone online / WhatsApp logged out".
- `POST /api/wa/jobs/:id/ack` — `{status: "sent"|"failed",
  errorCode?, messageId?}`. Idempotent: acking an already-acked job
  returns 200 without side effects. Job row is deleted/expired after
  ack; only masked metadata is kept for audit.
- Enqueue is internal to `POST /api/otp/request` (existing guest
  endpoint): generate code → insert job (payload AES-GCM-encrypted
  with a key derived from `WA_API_SECRET`, so D1 never holds a
  plaintext OTP or full message) → wait/poll D1 for ack up to ~25s →
  on `sent`, store OTP hash in Neon + consume rate-limit slot exactly
  as today → on timeout/failure, delete job, return 503
  `whatsapp_unavailable`, store nothing, burn no rate-limit slot.
  This preserves today's semantics ("hash stored only after successful
  send") with ~0–2.5s extra latency; portal already shows a sending
  state and 60s resend countdown, unchanged.

### Job lifecycle & safety
- Job expiry 120s (OTP itself valid 5 min; a job claimed after 2 min
  is stale — guest can resend). Expired jobs are never claimed and are
  swept opportunistically on enqueue/claim.
- Claim lease 30s: if the app dies mid-send, the job returns to
  pending (if unexpired) — at-least-once delivery; duplicate OTP
  message is harmless (same code), missing OTP is not.
- Idempotency key = job id (UUID) end to end; ack is idempotent;
  enqueue is one row per guest request (existing per-phone 3/min and
  per-IP 15/hr limits unchanged, checked before enqueue).
- No OTP in logs anywhere; phone numbers masked in app + Worker logs;
  payload encrypted at rest in D1; job deleted on ack/expiry.
- Single-device assumption: one spare phone claims jobs. `deviceId`
  is recorded for audit; if a second phone is ever added, claim
  atomicity already prevents double-send of the same job (lease +
  status transition in one UPDATE … WHERE status='pending').

## App internals

- Kotlin shell: MainActivity (status/pairing/setup), foreground
  service in process `:node`, boot receiver, EncryptedSharedPreferences
  for the secret (Keystore-backed), config handed to Node via a
  private `config.json` (filesDir, app-private) — secret never in
  intents/logs.
- Node side (`nodejs-project/main.js`): Baileys manager ported from
  `apps/wa-baileys-otp/src/whatsapp.ts` (reconnect backoff, watchdog,
  LID-preferred send, `onWhatsApp` check, pairing code via
  `requestPairingCode`), writes `status.json` (state, pairing code,
  last job result, masked) that the UI polls; poll loop claims jobs
  only when WhatsApp state is `open` (still heartbeats otherwise so
  the Worker/admin can see "phone online, WhatsApp logged out").
- Auth state in app-private `filesDir/auth_info` (survives app
  updates; lost on uninstall — re-pair then). "Reset WhatsApp link"
  button = stop service, delete auth_info, restart (replaces the
  Termux `rm -rf` dance).
- Restart semantics: Node starts once per process, so service restart
  kills the `:node` process and starts a fresh one.

## Sources (accessed 2026-12-17)
- nodejs-mobile / RN plugin 18.20.4, versioning + pinning:
  https://docsearch.algolia.com/mcp/docs/repo/nodejs-mobile/nodejs-mobile-react-native
- Always-on Node on Android (foreground service, own process,
  useLegacyPackaging, libc++_shared, battery):
  https://poojan.technokari.com/blog/run-nodejs-android-foreground-service
- Pure-Kotlin JNI embedding pattern, libnode.so from npm package:
  https://github.com/doolijb/serene-pub/blob/HEAD/android/README.md
- Shipping nodejs-mobile foreground-service apps:
  https://npm.io/package/@comapeo/core-react-native
- Baileys 7 vs legacy 6.7.24, Node ≥20, advisory minimum versions:
  https://omni.z-api.io/academy/articles/baileys-v7-lts-2027-keep-session-current/
  https://bot-hosting.net/blog/host-a-whatsapp-bot-baileys
- Cobalt Java 25 target, pre-1.0:
  https://raw.githubusercontent.com/Auties00/Cobalt/master/README.md
- whatsmeow pairing-code + maintenance:
  https://whatsapp.checkleaked.cc/blog/whatsmeow-go-whatsapp-libraries
- whatsmeow embedded in Android apps:
  https://github.com/jean-voila/Messenfeur/
- Chaquopy Android embedding:
  https://chaquo.com/chaquopy/doc/16.0/android.html
