"use client";
import { Gauge, MapPin, Timer, Wifi } from "lucide-react";
import RoleGate from "@/components/RoleGate";
import { Card, DarkCard, DemoBadge, Eyebrow, PageHead, PillLink, ProgressRing, StatTile } from "@/components/ui";
import { DEMO_GUEST as D } from "@/lib/demo";
import { useLang } from "@/components/LanguageProvider";
import { useRole } from "@/components/RoleProvider";
import { fmt } from "@/lib/i18n";
import { Reveal } from "@/components/motion";

export default function MyWifiPage() {
  const { t } = useLang();
  const { guestPhone } = useRole();
  const p = D.currentPack;
  return (
    <div className="hd-fade-up space-y-5">
      <PageHead eyebrow={t.welcomeEyebrow} title={t.navMy} subtitle={t.heroMySub} icon={Wifi} right={<DemoBadge label={t.demoWord} />} />
      <RoleGate>

      {guestPhone ? (
        <Card>
          <p className="text-sm font-bold">{fmt(t.loggedInAs, { phone: `+91 ${guestPhone.slice(0, 2)}•••••${guestPhone.slice(-3)}` })}</p>
          <p className="mt-0.5 text-sm text-ink/55">{t.guestSessionKept}</p>
          <p className="mt-2 text-xs text-ink/50">{t.demoDashboardHint}</p>
        </Card>
      ) : (
        <Card>
          <DemoBadge label={t.demoWord} />
          <p className="mt-2 text-sm font-medium">{t.demoDashboard}</p>
          <p className="mt-0.5 text-sm text-ink/55">{t.demoDashboardHint}</p>
          <PillLink href="/login" className="mt-4">{t.loginWithNumber}</PillLink>
        </Card>
      )}

      <DarkCard>
        <div className="flex items-start justify-between">
          <Eyebrow dark>{t.currentPack}</Eyebrow>
          <span className="flex items-center gap-1.5 rounded-full bg-leaf-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
            <span aria-hidden className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-70" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-300" /></span> {t.active}
          </span>
        </div>
        <h2 className="mt-2 text-xl font-bold tracking-tight">{t.demoPackDay}</h2>
        <div className="mt-4 flex items-center gap-5">
          <ProgressRing pct={p.ringPct} label={t.timeLeftShort} sub={t.timeLeft} />
          <div className="min-w-0 flex-1">
            <Eyebrow dark>{t.dataUsed}</Eyebrow>
            <p className="mt-1 text-2xl font-bold tracking-tight">{p.dataUsed}</p>
            <p className="text-xs text-white/50">{fmt(t.ofTotal, { total: p.dataTotal })}</p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuenow={p.dataPct} aria-valuemin={0} aria-valuemax={100} aria-label={t.dataUsed}>
              <div className="hd-progress-anim h-full rounded-full bg-accent" style={{ width: `${p.dataPct}%` }} />
            </div>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-white/10 pt-4 text-sm">
          <div><dt className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-white/45"><Gauge size={12} aria-hidden /> {t.speed}</dt><dd className="mt-1 font-semibold">{p.speed}</dd></div>
          <div><dt className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-white/45"><MapPin size={12} aria-hidden /> {t.location}</dt><dd className="mt-1 font-semibold">{t.demoHostShop}</dd></div>
          <div><dt className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-white/45"><Timer size={12} aria-hidden /> {t.ends}</dt><dd className="mt-1 font-semibold">{t.endsTomorrow}</dd></div>
        </dl>
      </DarkCard>

      <Reveal><section aria-label={t.last30Days}>
        <h2 className="mb-3 text-sm font-bold">{t.last30Days} <span className="font-medium text-ink/45">({t.demoWord})</span></h2>
        <div className="grid grid-cols-2 gap-3">
          <StatTile label={t.sessions} value={D.last30.sessions} />
          <StatTile label={t.data} value={D.last30.data} />
          <StatTile label={t.minutesWord} value={D.last30.minutes} />
          <StatTile label={t.spent} value={D.last30.spent} />
        </div>
      </section></Reveal>

      <Reveal delay={60}><Card>
        <h2 className="font-bold">{t.howToConnect}</h2>
        <ol className="mt-3 space-y-3 text-sm leading-relaxed text-ink/70">
          {[t.connectStep1, t.connectStep2, t.connectStep3].map((step, i) => (
            <li key={step} className="flex gap-3">
              <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-coal text-xs font-bold text-white">{i + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </Card></Reveal>
      </RoleGate>
    </div>
  );
}
