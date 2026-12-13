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
    <header className="sticky top-0 z-40 -mx-4 px-4 py-3.5 backdrop-blur-md [background:linear-gradient(180deg,rgba(244,246,249,.92),rgba(244,246,249,.65))]">
      {/* One line on every page: logo + "Hotspot De" name, the minimized
          language dropdown, and the Dashboard / Owner-login pill. */}
      <div className="flex items-center justify-between gap-1.5">
        <Link href="/" aria-label="Hotspot De" className="group hd-tap flex shrink-0 items-center gap-1.5 font-extrabold tracking-tight">
          <Logo size={34} />
          <span className="whitespace-nowrap text-[15px]">Hotspot De</span>
        </Link>
        <LanguageSwitcher />
        {signedIn === null ? (
          <span aria-hidden className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-coal px-2.5 py-2 text-xs font-semibold text-white opacity-0 shadow-soft">
            <Store size={14} aria-hidden /> {t.ownerLogin}
          </span>
        ) : (
          <Link href="/host" className="hd-tap flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-coal px-2.5 py-2 text-xs font-semibold text-white shadow-soft hover:bg-black">
            {signedIn
              ? <><LayoutDashboard size={14} aria-hidden /> {t.ownerDashboard}</>
              : <><Store size={14} aria-hidden /> {t.ownerLogin}</>}
          </Link>
        )}
      </div>
    </header>
  );
}

export function Footer() {
  const { t } = useLang();
  return (
    <footer className="pb-6 pt-2 text-center text-[11px] leading-relaxed text-ink/45">
      Hotspot De · {t.footerLine}
    </footer>
  );
}
