"use client";
import Link from "next/link";
import { LogOut, ShieldCheck, Store } from "lucide-react";
import { Card, DemoBadge, PageHead, PillLink } from "@/components/ui";
import { LANGS } from "@/lib/i18n";
import { DEMO_GUEST as D } from "@/lib/demo";
import { useLang } from "@/components/LanguageProvider";

export default function SettingsPage() {
  const { lang, setLang, t } = useLang();
  return (
    <div className="space-y-5">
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
        <h2 className="font-bold">{t.language}</h2>
        <div role="group" aria-label={t.language} className="mt-3 flex rounded-full bg-appbg p-1">
          {LANGS.map((l) => (
            <button key={l.code} type="button" aria-pressed={lang === l.code} onClick={() => setLang(l.code)}
              className={`flex-1 rounded-full px-3 py-2 text-sm font-semibold transition ${lang === l.code ? "bg-coal text-white" : "text-ink/60"}`}>
              {l.label}
            </button>
          ))}
        </div>
        <p className="mt-2.5 text-xs text-ink/50">{t.languageApplies}</p>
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

      <Link href="/login" className="flex items-center justify-center gap-2 rounded-full bg-white py-3.5 text-sm font-semibold text-red-600 shadow-soft">
        <LogOut size={16} aria-hidden /> {t.logOut}
      </Link>
    </div>
  );
}
