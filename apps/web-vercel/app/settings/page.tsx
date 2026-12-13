"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, ShieldCheck, Store } from "lucide-react";
import { Card, DemoBadge, PageHead, PillLink } from "@/components/ui";
import { DEMO_GUEST as D } from "@/lib/demo";
import { useLang } from "@/components/LanguageProvider";
import { getSupabase } from "@/lib/supabase";
import { Reveal, Spinner } from "@/components/motion";

export default function SettingsPage() {
  const { t } = useLang();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  async function logOut() {
    setSigningOut(true);
    try { await getSupabase()?.auth.signOut(); } catch { /* still leave */ }
    router.push("/login");
  }
  return (
    <div className="hd-fade-up space-y-5">
      <PageHead eyebrow="Hotspot De" title={t.navSettings} right={<DemoBadge label={t.demoWord} />} />

      <Card>
        <h2 className="font-bold">{t.account}</h2>
        <dl className="mt-3 space-y-2.5 text-sm">
          <div className="flex justify-between"><dt className="text-ink/55">{t.phone}</dt><dd className="font-semibold">{D.phoneMasked}</dd></div>
          <div className="flex justify-between"><dt className="text-ink/55">{t.memberSince}</dt><dd className="font-semibold">{t.memberSinceValue}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-ink/50">{t.demoAccountNote}</p>
      </Card>

      <Card>
        <h2 className="flex items-center gap-2 font-bold"><Store size={18} aria-hidden /> {t.mode}</h2>
        <p className="mt-1.5 text-sm text-ink/60">{t.modeText}</p>
        <PillLink href="/host" className="mt-4">{t.switchHostMode}</PillLink>
      </Card>

      <Card>
        <h2 className="flex items-center gap-2 font-bold"><ShieldCheck size={18} aria-hidden /> {t.privacy}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink/60">{t.privacyText}</p>
      </Card>

      <button type="button" onClick={logOut} disabled={signingOut} aria-busy={signingOut}
        className="group hd-tap flex w-full items-center justify-center gap-2 rounded-full bg-white py-3.5 text-sm font-semibold text-red-600 shadow-soft disabled:opacity-50">
        {signingOut ? <Spinner /> : <LogOut size={16} aria-hidden className="transition-transform group-hover:translate-x-0.5" />} {t.logOut}
      </button>
    </div>
  );
}
