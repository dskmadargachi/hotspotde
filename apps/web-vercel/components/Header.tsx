"use client";
import Link from "next/link";
import { Store } from "lucide-react";
import Logo from "@/components/Logo";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useLang } from "@/components/LanguageProvider";

export default function Header() {
  const { t } = useLang();
  return (
    <header className="py-4">
      <div className="flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5 font-extrabold tracking-tight">
          <Logo size={40} />
          Hotspot De
        </Link>
        <Link href="/host" className="flex items-center gap-1.5 rounded-full bg-coal px-3.5 py-2 text-xs font-semibold text-white shadow-soft">
          <Store size={15} aria-hidden /> {t.ownerLogin}
        </Link>
      </div>
      <div className="mt-3 flex justify-end">
        <LanguageSwitcher />
      </div>
    </header>
  );
}

export function Footer() {
  const { t } = useLang();
  return (
    <footer className="pb-28 text-center text-[11px] leading-relaxed text-ink/45">
      Hotspot De · hotspotde.in · {t.footerLine}
      <br />{t.support}: support@hotspotde.in
    </footer>
  );
}
