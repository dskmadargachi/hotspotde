"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { LayoutDashboard, Store } from "lucide-react";
import Logo from "@/components/Logo";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useLang } from "@/components/LanguageProvider";
import { getSupabase } from "@/lib/supabase";

export default function Header() {
  const { t } = useLang();
  // null = auth state not known yet; render an invisible placeholder pill so
  // a logged-in host never sees a flash of "Owner login" (and vice versa).
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) { setSignedIn(false); return; }
    supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setSignedIn(Boolean(session));
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <header className="py-4">
      <div className="flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5 font-extrabold tracking-tight">
          <Logo size={40} />
          Hotspot De
        </Link>
        {signedIn === null ? (
          <span aria-hidden className="flex items-center gap-1.5 rounded-full bg-coal px-3.5 py-2 text-xs font-semibold text-white opacity-0 shadow-soft">
            <Store size={15} aria-hidden /> {t.ownerLogin}
          </span>
        ) : (
          <Link href="/host" className="flex items-center gap-1.5 rounded-full bg-coal px-3.5 py-2 text-xs font-semibold text-white shadow-soft">
            {signedIn
              ? <><LayoutDashboard size={15} aria-hidden /> {t.ownerDashboard}</>
              : <><Store size={15} aria-hidden /> {t.ownerLogin}</>}
          </Link>
        )}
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
