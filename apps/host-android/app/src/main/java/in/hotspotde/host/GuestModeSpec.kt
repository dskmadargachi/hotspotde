package `in`.hotspotde.host

/**
 * PHASE 2 SPEC ONLY — no code yet.
 *
 * Guest mode (same app) for enforceable packs without a router:
 * 1. Guest scans host QR (contains SSID/password + host id).
 * 2. Join local-only hotspot via WifiNetworkSpecifier +
 *    ConnectivityManager.requestNetwork (Android 10+, system approval
 *    dialog; network is app-scoped, so step 3 is required for other apps).
 * 3. VpnService (user consent dialog) captures guest TCP + DNS and
 *    forwards to host phone's authenticated HTTP/SOCKS5 proxy over the
 *    local hotspot; host proxy egresses via host mobile data and
 *    enforces per-guest time/data quota + cutoff.
 * Limits: UDP/QUIC/calls/games mostly broken; single VPN slot;
 * host proxy sees connection metadata (privacy notice + consent);
 * significant implementation (tun2socks-style packet handling) —
 * evaluate maintained libraries before building from scratch.
 */
object GuestModeSpec
