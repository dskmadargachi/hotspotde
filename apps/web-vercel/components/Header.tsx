"use client";
import Link from "next/link";
import { LayoutDashboard, ShieldCheck } from "lucide-react";
import Logo from "@/components/Logo";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useLang } from "@/components/LanguageProvider";
import { useRole } from "@/components/RoleProvider";

/** One role at a time: a signed-in host sees Dashboard, admin sees
 *  Admin panel. Logged-out visitors and guests see NO owner login
 *  button (host login lives at /host directly). While the role
 *  resolves, nothing is shown rather than flashing a wrong button. */
export default function Header() {
  const { t } = useLang();
  const { role } = useRole();
  const pill =
    role === "admin" ? { href: "/admin", Icon: ShieldCheck, label: t.adminPanel }
    : role === "host" ? { href: "/host", Icon: LayoutDashboard, label: t.ownerDashboard }
    : null;
  const homeHref = role === "admin" ? "/admin" : role === "host" ? "/host" : "/";
  return (
    <header className="sticky top-0 z-40 -mx-4 px-4 py-3.5 backdrop-blur-md [background:linear-gradient(180deg,rgba(244,246,249,.92),rgba(244,246,249,.65))]">
      {/* One line on every page: logo + "Hotspot De" name, the minimized
          language dropdown, and the single role pill. */}
      <div className="flex items-center gap-1.5">
        <Link href={homeHref} aria-label="Hotspot De" className="group hd-tap flex min-h-11 shrink-0 items-center gap-1.5 font-extrabold tracking-tight">
          <Logo size={32} />
          {/* Wordmark always visible — most phones are ≤380px wide, so
              never hide it; small text keeps logo+name+EN(+pill) on
              one line at 320px+. */}
          <span className="whitespace-nowrap text-sm min-[400px]:text-[15px]">Hotspot De</span>
        </Link>
        <span className="ml-auto flex items-center gap-1.5"><LanguageSwitcher />
        {pill && (
          <Link href={pill.href} className="hd-tap flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-coal px-3 py-2 text-xs font-semibold text-white shadow-soft hover:bg-black">
            <pill.Icon size={14} aria-hidden /> {pill.label}
          </Link>
        )}</span>
      </div>
    </header>
  );
}

export function Footer() {
  const { t } = useLang();
  return (
    <footer className="px-1 pb-6 pt-4">
      <p className="flex items-center gap-2 font-extrabold tracking-tight"><Logo size={26} /> Hotspot De</p>
      <p className="mt-2 text-sm text-ink/65">{t.footerLine}</p>
      <p className="mt-1 flex gap-5 text-sm font-semibold text-ink/70"><Link href="/privacy" className="inline-flex min-h-11 items-center underline">{t.privacy}</Link><Link href="/terms" className="inline-flex min-h-11 items-center underline">{t.termsWord}</Link></p>
      <p className="mt-3 text-xs text-ink/65">© 2026 Hotspot De</p>
    </footer>
  );
}
