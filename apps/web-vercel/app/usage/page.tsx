"use client";
import { BarChart3, MapPin, Package, ReceiptIndianRupee } from "lucide-react";
import RoleGate from "@/components/RoleGate";
import { useRole } from "@/components/RoleProvider";
import { BarChart, Card, DemoBadge, Eyebrow, PageHead, PillLink } from "@/components/ui";
import { DEMO_GUEST as D } from "@/lib/demo";
import { useLang } from "@/components/LanguageProvider";
import { Reveal } from "@/components/motion";

function Row({ Icon, name, when, right, status, statusActive }: { Icon: typeof Package; name: string; when: string; right?: string; status?: string; statusActive?: boolean }) {
  return (
    <li className="group flex items-center gap-3 rounded-2xl px-1 py-3 transition hover:bg-appbg/60">
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-appbg text-coal"><Icon size={16} className="hd-icon-wiggle" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{name}</span>
        <span className="block text-xs text-ink/50">{when}</span>
      </span>
      <span className="text-right">
        {right && <span className="block text-sm font-bold">{right}</span>}
        {status && <span className={`block text-xs font-semibold ${statusActive ? "text-leaf-600" : "text-ink/45"}`}>{status}</span>}
      </span>
    </li>
  );
}

export default function UsagePage() {
  const { t } = useLang();
  const { guestPhone } = useRole();
  const recentPacks = [
    { name: t.demoPackDay, when: t.whenToday, right: D.recentPacks[0].used, status: t.statusActive, statusActive: true },
    { name: t.demoPackHour, when: t.when3DaysAgo, right: D.recentPacks[1].used, status: t.statusEnded, statusActive: false },
  ];
  const recentPayments = [
    { name: t.demoPackDay, when: t.whenTodayUpi, right: D.recentPayments[0].amount, status: t.statusPaid, statusActive: true },
    { name: t.demoPackHour, when: t.when3DaysAgoUpi, right: D.recentPayments[1].amount, status: t.statusPaid, statusActive: true },
  ];
  const places = [
    { name: t.demoHostShop, when: t.whenToday },
    { name: t.demoNeighbourHome, when: t.when3DaysAgo },
  ];
  return (
    <div className="hd-fade-up space-y-5">
      <PageHead eyebrow="Hotspot De" title={t.navUsage} subtitle={t.heroUsageSub} icon={BarChart3} right={<DemoBadge label={t.demoWord} />} />
      <RoleGate>
      {!guestPhone && (
        <Card>
          <h2 className="font-bold">{t.usageEmptyTitle}</h2>
          <p className="mt-1 text-sm leading-relaxed text-ink/60">{t.usageEmptyText}</p>
          <PillLink href="/packs" className="mt-4">{t.buyPackCta}</PillLink>
          <p className="mt-3 text-xs text-ink/50">{t.sampleBelow}</p>
        </Card>
      )}

      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <Eyebrow>{t.dataLast14}</Eyebrow>
            <p className="mt-1 text-2xl font-bold tracking-tight">{D.usageTotal}</p>
          </div>
          <div className="flex gap-3 text-[11px] font-semibold text-ink/55">
            <span className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-sm bg-coal" /> {t.data}</span>
            <span className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-3 bg-ink/45" /> {t.sessions}</span>
          </div>
        </div>
        <div className="mt-4">
          <BarChart values={D.usage14d} labels={[t.daysAgo14, t.daysAgo7, t.today]} />
        </div>
      </Card>

      <Card>
        <h2 className="font-bold">{t.recentPacks}</h2>
        <ul className="mt-1 divide-y divide-appbg">
          {recentPacks.map((p) => <Row key={p.name + p.when} Icon={Package} name={p.name} when={p.when} right={p.right} status={p.status} statusActive={p.statusActive} />)}
        </ul>
      </Card>

      <Card>
        <h2 className="font-bold">{t.recentPayments}</h2>
        <ul className="mt-1 divide-y divide-appbg">
          {recentPayments.map((p) => <Row key={p.name + p.when} Icon={ReceiptIndianRupee} name={p.name} when={p.when} right={p.right} status={p.status} statusActive={p.statusActive} />)}
        </ul>
      </Card>

      <Card>
        <h2 className="font-bold">{t.placesUsed}</h2>
        <ul className="mt-1 divide-y divide-appbg">
          {places.map((p) => <Row key={p.name} Icon={MapPin} name={p.name} when={p.when} />)}
        </ul>
      </Card>

      <p className="px-1 text-xs leading-relaxed text-ink/50">{t.usageDemoNote}</p>
      </RoleGate>
    </div>
  );
}
