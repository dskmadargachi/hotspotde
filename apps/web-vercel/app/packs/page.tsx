"use client";
import { Package } from "lucide-react";
import { Card, PageHead, PillLink } from "@/components/ui";
import RoleGate from "@/components/RoleGate";
import { useLang } from "@/components/LanguageProvider";
import { Reveal } from "@/components/motion";

export default function PacksPage() {
  const { t } = useLang();
  const PACKS = [
    { id: "free15", name: t.free, price: "₹0", forWho: t.packForWhoFree, validity: t.minutes, speed: "5 Mbps", data: t.unlimitedData, devices: t.oneDevice },
    { id: "hour5", name: t.hour, price: "₹5", forWho: t.packForWhoHour, validity: t.hour, speed: "5 Mbps", data: t.unlimitedData, devices: t.oneDevice, popular: true },
    { id: "day10", name: t.day, price: "₹10", forWho: t.packForWhoDay, validity: t.day, speed: "5 Mbps", data: t.unlimitedData, devices: t.oneDevice },
  ];
  return (
    <div className="hd-fade-up space-y-4">
      <PageHead eyebrow="Hotspot De" title={t.navPacks} subtitle={t.heroPacksSub} icon={Package} />
      <RoleGate>
      <Card className="!p-4"><p className="text-sm font-semibold leading-relaxed">{t.packsSteps}</p><p className="mt-1 text-sm text-ink/55">{t.packsIntro}</p></Card>
      {PACKS.map((p, i) => (
        <Reveal key={p.name} delay={i * 70}><Card className={p.popular ? "ring-2 ring-leaf-500/50" : ""}>
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg font-bold tracking-tight">
              {p.name}
              {p.popular && <span className="hd-pop ml-2 rounded-full bg-leaf-50 px-2 py-0.5 align-middle text-[11px] font-bold text-leaf-600">{t.mostPopular}</span>}
            </h2>
            <p className="text-xl font-bold tracking-tight">{p.price}</p>
          </div>
          <p className="mt-1 text-sm text-ink/55">{p.forWho}</p>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-medium text-ink/55">
            <span>{p.speed}</span><span>{p.data}</span><span>{p.devices}</span>
          </p>
          <PillLink href={`/login?pack=${p.id}`} className="mt-4">{p.price === "₹0" ? t.startFree : `${t.buy} · ${p.price}`}</PillLink>
        </Card></Reveal>
      ))}
      <p className="px-1 text-xs leading-relaxed text-ink/50">{t.packsNote}</p>
      </RoleGate>
    </div>
  );
}
