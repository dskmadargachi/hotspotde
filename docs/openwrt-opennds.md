# OpenWrt + openNDS router setup (per host)

1. Flash OpenWrt on a supported router; install packages:
   `opkg update && opkg install opennds` (plus `wpad`/`hostapd` as needed).
2. Create the guest SSID (e.g. `HotspotDe-Free`) on its own interface/VLAN, client-isolated, rate-limited.
3. Configure `/etc/config/opennds` (FAS Level 3, remote FAS = Cloudflare Worker):

```text
config opennds
    option enabled '1'
    option gatewayname 'host-<unique-id>'        # must match routers.gateway_id in DB
    option gatewayfqdn 'portal.hotspotde.in'
    option maxclients '50'
    option sessiontimeout '0'                    # per-session timeout comes from authmon reply
    option fasport '443'
    option faspath '/nds/auth'
    option faskey '<32-byte secret, same as Worker FAS_KEY>'
    option fas_secure_enabled '3'                # Level 3: AES-256-CBC encrypted FAS payload
    option fas_remoteip '<resolved api.hotspotde.in>'  # or use fasfqdn if your build supports it
    option fasfqdn 'api.hotspotde.in'
    option authmon_enabled '1'
    option preauthidletimeout '30'
    # RFC 8908 captive portal API (DHCP option 114) is advertised by dnsmasq:
    #   dhcp-option=114,https://api.hotspotde.in/captive-api
```

Exact option names vary by openNDS version — check `opennds -h` / upstream docs for your build, especially FAS Level 3 + authmon settings. The Worker implements:
- `GET /nds/auth?fas=...` → decrypts, stores session in KV, redirects guest to `https://portal.hotspotde.in/login?session=<uuid>`.
- `POST /nds/auth` (authmon poll) → returns queued `rhid timeout upload download ...` lines, one per approved guest.
- `GET /captive-api` → RFC 8908 JSON so iOS/Android auto-open the portal.

4. Whitelist (walled garden) before auth: `portal.hotspotde.in`, `api.hotspotde.in`, `auth.hotspotde.in`, plus payment/UPI domains if charging, and WhatsApp is **not** needed on the guest device (OTP arrives on their phone via mobile data/SMS app — guests on Wi-Fi-only devices may need the portal domains only).
5. Heartbeat: cron on router curling the Worker (or Supabase REST with service key via backend) every 60s to flip `routers.status` online; dashboard subscribes via Supabase Realtime.
