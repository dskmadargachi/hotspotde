"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Home, LayoutDashboard, Package, Settings, ShieldCheck, Wifi } from "lucide-react";
import { useLang } from "@/components/LanguageProvider";
import { useRole } from "@/components/RoleProvider";
import type { Dict } from "@/lib/i18n";
import type { Role } from "@/lib/roles";

type Item = { href: string; labelKey: keyof Dict; Icon: typeof Home };
/** Navigation follows the single current role: guests get guest tabs,
 *  hosts get their dashboard, admin gets the panel. No mixed menus. */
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
    { href: "/", labelKey: "navHome", Icon: Home },
    { href: "/settings", labelKey: "navSettings", Icon: Settings },
  ],
  admin: [
    { href: "/admin", labelKey: "adminPanel", Icon: ShieldCheck },
    { href: "/host", labelKey: "ownerDashboard", Icon: LayoutDashboard },
    { href: "/", labelKey: "navHome", Icon: Home },
    { href: "/settings", labelKey: "navSettings", Icon: Settings },
  ],
};

export default function BottomNav() {
  const pathname = usePathname() || "/";
  const { t } = useLang();
  const { role } = useRole();
  return (
    <nav aria-label={t.navLabel} className="fixed inset-x-0 bottom-0 z-40">
      <div className="mx-auto w-full max-w-md px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between rounded-full bg-white/95 p-1.5 shadow-card ring-1 ring-black/5 backdrop-blur">
          {role === null ? (
            /* Neutral placeholder while the role resolves — no wrong-role tabs. */
            <div aria-hidden className="flex w-full items-center justify-between px-2 py-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className="hd-skeleton h-8 w-10 rounded-full" />
              ))}
            </div>
          ) : ITEMS[role].map(({ href, labelKey, Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                className={`hd-tap flex flex-1 flex-col items-center gap-0.5 rounded-full px-1 py-2 text-[10px] font-semibold transition-colors duration-300 ${active ? "bg-coal text-white" : "text-ink/55 hover:text-ink"}`}>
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
