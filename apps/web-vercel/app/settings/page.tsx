"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { LogOut, ShieldCheck, Store } from "lucide-react";
import { Card, DemoBadge, PageHead, PillLink } from "@/components/ui";
import { LANGS, type Lang } from "@/lib/i18n";
import { DEMO_GUEST as D } from "@/lib/demo";

export default function SettingsPage() {
  const [lang, setLang] = useState<Lang>("en");
  useEffect(() => {
    const saved = localStorage.getItem("hotspotde-lang") as Lang | null;
    if (saved && LANGS.some((l) => l.code === saved)) setLang(saved);
  }, []);
  function choose(l: Lang) {
    setLang(l);
    localStorage.setItem("hotspotde-lang", l);
  }
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Hotspot De" title="Settings" right={<DemoBadge />} />

      <Card>
        <h2 className="font-bold">Account</h2>
        <dl className="mt-3 space-y-2.5 text-sm">
          <div className="flex justify-between"><dt className="text-ink/55">Phone</dt><dd className="font-semibold">{D.phoneMasked}</dd></div>
          <div className="flex justify-between"><dt className="text-ink/55">Member since</dt><dd className="font-semibold">{D.memberSince}</dd></div>
        </dl>
        <p className="mt-3 text-xs text-ink/50">Demo account details — log in with your number to see your own.</p>
      </Card>

      <Card>
        <h2 className="font-bold">Language</h2>
        <div role="group" aria-label="Language" className="mt-3 flex rounded-full bg-appbg p-1">
          {LANGS.map((l) => (
            <button key={l.code} type="button" aria-pressed={lang === l.code} onClick={() => choose(l.code)}
              className={`flex-1 rounded-full px-3 py-2 text-sm font-semibold transition ${lang === l.code ? "bg-coal text-white" : "text-ink/60"}`}>
              {l.label}
            </button>
          ))}
        </div>
        <p className="mt-2.5 text-xs text-ink/50">Applies to the Wi-Fi login page.</p>
      </Card>

      <Card>
        <h2 className="flex items-center gap-2 font-bold"><Store size={18} aria-hidden /> Mode</h2>
        <p className="mt-1.5 text-sm text-ink/60">Want to share your own Wi-Fi and earn 30% of every guest pack?</p>
        <PillLink href="/host" className="mt-4">Switch to host mode</PillLink>
      </Card>

      <Card>
        <h2 className="flex items-center gap-2 font-bold"><ShieldCheck size={18} aria-hidden /> Privacy</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink/60">
          You only see your own data. Wi-Fi hosts never see your phone number or device details —
          guest identities are anonymised in the host dashboard.
        </p>
      </Card>

      <Link href="/login" className="flex items-center justify-center gap-2 rounded-full bg-white py-3.5 text-sm font-semibold text-red-600 shadow-soft">
        <LogOut size={16} aria-hidden /> Log out
      </Link>
    </div>
  );
}
