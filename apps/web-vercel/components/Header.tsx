"use client";
import Link from "next/link";
import { LayoutDashboard, ShieldCheck, Store } from "lucide-react";
import Logo from "@/components/Logo";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useLang } from "@/components/LanguageProvider";
import { useRole } from "@/components/RoleProvider";

/** One role at a time: guest sees Owner login, a signed-in host sees
 *  Dashboard, admin sees Admin panel. While the role resolves, an
 *  invisible placeholder keeps the line stable without flashing the
 *  wrong role's button. */
export default function Header() {
  const { t } = useLang();
  const { role } = useRole();
  const pill =
    role === "admin" ? { href: "/admin", Icon: ShieldCheck, label: t.adminPanel }
    : role === "host" ? { href: "/host", Icon: LayoutDashboard, label: t.ownerDashboard }
    : { href: "/host", Icon: Store, label: t.ownerLogin };
  const homeHref = role === "admin" ? "/admin" : role === "host" ? "/host" : "/";
  return (
    <header className="sticky top-0 z-40 -mx-4 px-4 py-3.5 backdrop-blur-md [background:linear-gradient(180deg,rgba(244,246,249,.92),rgba(244,246,249,.65))]">
      {/* One line on every page: logo + "Hotspot De" name, the minimized
          language dropdown, and the single role pill. */}
      <div className="flex items-center justify-between gap-1.5">
        <Link href={homeHref} aria-label="Hotspot De" className="group hd-tap flex shrink-0 items-center gap-1.5 font-extrabold tracking-tight">
          <Logo size={34} />
          <span className="whitespace-nowrap text-[15px]">Hotspot De</span>
        </Link>
        <LanguageSwitcher />
        {role === null ? (
          <span aria-hidden className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-coal px-2.5 py-2 text-xs font-semibold text-white opacity-0 shadow-soft">
            <Store size={14} aria-hidden /> {t.ownerLogin}
          </span>
        ) : (
          <Link href={pill.href} className="hd-tap flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-coal px-2.5 py-2 text-xs font-semibold text-white shadow-soft hover:bg-black">
            <pill.Icon size={14} aria-hidden /> {pill.label}
          </Link>
        )}
      </div>
    </header>
  );
}

export function Footer() {
  const { t } = useLang();
  return (
    <footer className="px-1 pb-6 pt-4">
      <p className="flex items-center gap-2 font-extrabold tracking-tight"><Logo size={26} /> Hotspot De</p>
      <p className="mt-2 text-sm text-ink/55">{t.footerLine}</p>
      <p className="mt-3 flex gap-5 text-sm font-semibold text-ink/70"><Link href="/privacy" className="underline">{t.privacy}</Link><Link href="/terms" className="underline">{t.termsWord}</Link></p>
      <p className="mt-3 text-xs text-ink/45">© 2026 Hotspot De</p>
    </footer>
  );
}
