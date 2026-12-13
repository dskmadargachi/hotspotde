"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BarChart3, Bell, Home, LayoutDashboard, Package, Settings, ShieldCheck, Wallet, Wifi } from "lucide-react";
import { useLang } from "@/components/LanguageProvider";
import { useRole } from "@/components/RoleProvider";
import type { Dict } from "@/lib/i18n";
import type { Role } from "@/lib/roles";

type Item = { href: string; labelKey: keyof Dict; Icon: typeof Home };
/** Navigation follows the single current role — each role sees only its
 *  own buttons, never a mixed menu:
 *  guest: Home / My Wi-Fi / Packs / Usage / Settings
 *  host:  Dashboard / Earnings / Alerts / Settings (earnings & alerts are
 *         sections of the host dashboard)
 *  admin: Admin panel / Settings only — admin mode is separate from
 *         the host dashboard; exit admin mode to return to host. */
const ITEMS: Record<Role, Item[]> = {
  guest: [
    { href: "/", labelKey: "navHome", Icon: Home },
    { href: "/my", labelKey: "navMy", Icon: Wifi },
    { href: "/packs", labelKey: "navPacks", Icon: Package },
    { href: "/usage", labelKey: "navUsage", Icon: BarChart3 },
    { href: "/settings", labelKey: "navSettings", Icon: Settings },
  ],
  host: [
    { href: "/host", labelKey: "ownerDashboard", Icon: LayoutDashboard },
    { href: "/host#earnings", labelKey: "navEarnings", Icon: Wallet },
    { href: "/host#alerts", labelKey: "alerts", Icon: Bell },
    { href: "/settings", labelKey: "navSettings", Icon: Settings },
  ],
  admin: [
    { href: "/admin", labelKey: "adminPanel", Icon: ShieldCheck },
    { href: "/settings", labelKey: "navSettings", Icon: Settings },
  ],
};

export default function BottomNav() {
  const pathname = usePathname() || "/";
  const { t } = useLang();
  const { role, guestSession } = useRole();
  const [hash, setHash] = useState("");
  useEffect(() => {
    const read = () => setHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [pathname]);

  const isActive = (href: string) => {
    const [path, frag] = href.split("#");
    if (frag) return pathname === path && hash === `#${frag}`;
    if (path === "/") return pathname === "/";
    if (pathname === path) {
      return !(role && ITEMS[role].some((i) => i.href.startsWith(`${path}#`) && hash === `#${i.href.split("#")[1]}`));
    }
    return pathname.startsWith(`${path}/`);
  };

  // Navbar is for signed-in users only (guest, host/owner, or admin);
  // logged-out visitors don't see it at all.
  const signedIn = role === "host" || role === "admin" || !!guestSession;
  if (!signedIn) return null;

  return (
    <nav aria-label={t.navLabel} className="fixed inset-x-0 bottom-0 z-40">
      <div className="mx-auto w-full max-w-md px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between rounded-full bg-white/95 p-1.5 shadow-card ring-1 ring-black/5 backdrop-blur">
          {role === null ? (
            <div aria-hidden className="flex w-full items-center justify-between px-2 py-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className="hd-skeleton h-8 w-10 rounded-full" />
              ))}
            </div>
          ) : ITEMS[role].map(({ href, labelKey, Icon }) => {
            const active = isActive(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                onClick={() => setHash(href.includes("#") ? `#${href.split("#")[1]}` : "")}
                className={`hd-tap flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-2 text-[10px] font-semibold transition-colors duration-300 ${active ? "bg-coal text-white" : "text-ink/55 hover:text-ink"}`}>
                <Icon key={active ? "on" : "off"} size={19} strokeWidth={active ? 2.4 : 2} aria-hidden className={active ? "hd-nav-active-icon" : ""} />
                {t[labelKey]}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
