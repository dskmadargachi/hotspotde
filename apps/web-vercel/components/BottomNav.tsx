"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Home, Package, Settings, Wifi } from "lucide-react";

const ITEMS = [
  { href: "/", label: "Home", Icon: Home },
  { href: "/my", label: "My Wi-Fi", Icon: Wifi },
  { href: "/packs", label: "Packs", Icon: Package },
  { href: "/usage", label: "Usage", Icon: BarChart3 },
  { href: "/settings", label: "Settings", Icon: Settings },
];

export default function BottomNav() {
  const pathname = usePathname() || "/";
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40">
      <div className="mx-auto w-full max-w-md px-4 pb-4">
        <div className="flex items-center justify-between rounded-full bg-white/95 p-1.5 shadow-card ring-1 ring-black/5 backdrop-blur">
          {ITEMS.map(({ href, label, Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                className={`flex flex-1 flex-col items-center gap-0.5 rounded-full px-1 py-2 text-[10px] font-semibold transition ${active ? "bg-coal text-white" : "text-ink/55 hover:text-ink"}`}>
                <Icon size={19} strokeWidth={active ? 2.4 : 2} aria-hidden />
                {label}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
