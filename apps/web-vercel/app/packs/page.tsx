"use client";
import { Clock, Gauge, Package, Smartphone } from "lucide-react";
import { Card, PageHead, PillLink } from "@/components/ui";
import RoleGate from "@/components/RoleGate";
import { useLang } from "@/components/LanguageProvider";
import { Reveal } from "@/components/motion";
import { PACKS, PACK_SPEED_MBPS } from "@/lib/packs";

export default function PacksPage() {
  const { t } = useLang();
  return (
    <div className="hd-fade-up space-y-4">
      <PageHead eyebrow="Hotspot De" title={t.navPacks} subtitle={t.heroPacksSub} icon={Package} />
      <RoleGate>
      <Card className="!p-4"><p className="text-sm font-semibold leading-relaxed">{t.packsSteps}</p><p className="mt-1 text-sm text-ink/55">{t.packsIntro}</p></Card>
      <div className="space-y-3">
      {PACKS.map((p, i) => {
        const validity = p.id === "trial10" ? t.trialValidity : p.id === "gb10" ? t.useWithin7d : t.useWithin24h;
        const badge = p.badge === "popular" ? t.mostPopular : p.badge === "bestValue" ? t.bestValue : null;
        return (
        <Reveal key={p.id} delay={i * 60}><Card className={badge ? "ring-2 ring-leaf-500/50" : ""}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-xl font-extrabold tracking-tight">
                {t[p.labelKey]}
                {badge && <span className="hd-pop ml-2 rounded-full bg-leaf-50 px-2 py-0.5 align-middle text-[11px] font-bold text-leaf-600">{badge}</span>}
              </h2>
              <p className="mt-0.5 text-sm text-ink/55">{t[p.forWhoKey]}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-2xl font-extrabold tracking-tight">₹{p.priceInr}</p>
              {p.id === "gb10" && <p className="text-xs font-semibold text-ink/45 line-through">{t.wasPrice}</p>}
            </div>
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] font-medium text-ink/60">
            <li className="flex items-center gap-1.5"><Gauge size={14} aria-hidden /> {PACK_SPEED_MBPS} Mbps</li>
            <li className="flex items-center gap-1.5"><Clock size={14} aria-hidden /> {validity}</li>
            <li className="flex items-center gap-1.5"><Smartphone size={14} aria-hidden /> {t.oneDevice}</li>
          </ul>
          <PillLink href={`/login?pack=${p.id}`} className="mt-4">{p.priceInr === 0 ? t.startFree : `${t.buy} · ₹${p.priceInr}`}</PillLink>
        </Card></Reveal>
        );
      })}
      </div>
      <p className="px-1 text-xs leading-relaxed text-ink/50">{t.packsNote}</p>
      </RoleGate>
    </div>
  );
}
