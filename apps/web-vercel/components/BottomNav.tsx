"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Home, Package, Settings, Wifi } from "lucide-react";
import { useLang } from "@/components/LanguageProvider";
import type { Dict } from "@/lib/i18n";

const ITEMS: { href: string; labelKey: keyof Dict; Icon: typeof Home }[] = [
  { href: "/", labelKey: "navHome", Icon: Home },
  { href: "/my", labelKey: "navMy", Icon: Wifi },
  { href: "/packs", labelKey: "navPacks", Icon: Package },
  { href: "/usage", labelKey: "navUsage", Icon: BarChart3 },
  { href: "/settings", labelKey: "navSettings", Icon: Settings },
];

export default function BottomNav() {
  const pathname = usePathname() || "/";
  const { t } = useLang();
  return (
    <nav aria-label={t.navLabel} className="fixed inset-x-0 bottom-0 z-40">
      <div className="mx-auto w-full max-w-md px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between rounded-full bg-white/95 p-1.5 shadow-card ring-1 ring-black/5 backdrop-blur">
          {ITEMS.map(({ href, labelKey, Icon }) => {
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
