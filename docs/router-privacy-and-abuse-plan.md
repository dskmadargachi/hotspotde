# Router privacy & abuse-prevention plan

Status: **PLAN ONLY — not live yet.** No router is installed at the first
host site, so no traffic monitoring, filtering or logging described here
exists today. Implement and verify each item at router setup before
charging the public. Do not claim any of this to customers until it is
actually configured and tested.

## Principles

- Privacy first: collect the minimum metadata needed for billing,
  fair use and legal compliance. Never inspect content.
- The host must never see guest phone numbers, identities or activity.
  Host/admin views stay anonymised (counts, earnings, session totals).
- Guests must never reach the host's home network or devices.

## To implement on the OpenWrt router at setup

1. **Guest network isolation**
   - Separate guest SSID/VLAN and subnet; firewall rules deny guest →
     LAN (host phones/computers/NAS/router admin) and guest → guest
     (client isolation). Guests reach only the internet and the
     captive portal.
   - Router admin interface not reachable from the guest network;
     strong admin password, SSH key-only, auto security updates where
     possible.

2. **DNS filtering (category level, not content reading)**
   - Use a filtering resolver (e.g. Cloudflare for Families / Quad9)
     or local blocklists for known malware, phishing and illegal
     categories. This blocks known-bad domains at lookup time; it does
     not read messages, passwords or page content.
   - Note honestly: DNS filtering cannot catch everything (VPNs, DoH,
     direct IPs). It reduces risk; it is not surveillance and must not
     be sold as such.

3. **Per-guest fair-use limits**
   - Per-guest speed limit and data/time caps tied to the pack;
     session ends automatically when the pack expires.
   - Rate-limit new connections per guest to blunt spam/scanning abuse.

4. **Session metadata logging only**
   - Log only: session start/end time, data volume, pack, and a
     device identifier stored hashed (salted hash of MAC) where
     feasible — never raw browsing history, URLs, message content or
     credentials.
   - Keep logs only as long as PM-WANI / Indian law requires, then
     delete automatically. Restrict log access to the operator, not
     the host. Encrypt in transit and at rest where stored centrally.

5. **Abuse handling process**
   - Fair-use terms shown before OTP login (portal `/terms`), privacy
     explained in plain words (`/privacy`).
   - On a credible complaint (police/court/ISP notice): identify the
     session from metadata logs, suspend that guest, preserve only the
     records the law requires, and cooperate through proper legal
     channels. Do not hand guest data to the host or other customers.
   - Repeat misuse: block the number/device from buying packs.

6. **PM-WANI compliance checklist (verify before go-live)**
   - Confirm current DoT/PM-WANI requirements for PDO/PDOA role,
     log retention period, and any registration needed; align the
     retention in (4) with the actual requirement.
   - Captive portal shows terms + privacy before login (done in
     portal) and records acceptance with the session.

## Already true in the portal today

- Host dashboard and admin panel show anonymised guest counts/earnings
  only — no raw guest phone numbers or activity.
- Guest login consent line links the plain-language privacy and
  fair-use pages before OTP.
- No content inspection exists anywhere in the current stack.
