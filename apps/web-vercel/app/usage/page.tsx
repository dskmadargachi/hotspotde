"use client";
import { BarChart3, MapPin, Package, ReceiptIndianRupee } from "lucide-react";
import RoleGate from "@/components/RoleGate";
import { useRole } from "@/components/RoleProvider";
import { BarChart, Card, DemoBadge, Eyebrow, PageHead, PillButton, PillLink } from "@/components/ui";
import { Skeleton } from "@/components/motion";
import { DEMO_GUEST as D } from "@/lib/demo";
import { useLang } from "@/components/LanguageProvider";
import type { Dict } from "@/lib/i18n";
import { formatBytes, formatDateTime, useGuestSummary, type GuestPackSession } from "@/lib/guest";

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

function packName(t: Dict, s: GuestPackSession): string {
  if (s.packId === "trial10") return t.free;
  if (s.packId === "gb1") return `${t.gb1} · ₹5`;
  if (s.packId === "gb2") return `${t.gb2} · ₹10`;
  if (s.packId === "gb3") return `${t.gb3} · ₹15`;
  if (s.packId === "gb10") return `${t.gb10} · ₹45`;
  return s.packLabel; // legacy pack rows keep their old label
}

export default function UsagePage() {
  const { t } = useLang();
  const { guestSession } = useRole();
  const { state, retry } = useGuestSummary();
  const loggedIn = !!guestSession;

  const demoPacks = [
    { name: t.demoPackDay, when: t.whenToday, right: D.recentPacks[0].used, status: t.statusActive, statusActive: true },
    { name: t.demoPackHour, when: t.when3DaysAgo, right: D.recentPacks[1].used, status: t.statusEnded, statusActive: false },
  ];
  const demoPayments = [
    { name: t.demoPackDay, when: t.whenTodayUpi, right: D.recentPayments[0].amount, status: t.statusPaid, statusActive: true },
    { name: t.demoPackHour, when: t.when3DaysAgoUpi, right: D.recentPayments[1].amount, status: t.statusPaid, statusActive: true },
  ];
  const demoPlaces = [
    { name: t.demoHostShop, when: t.whenToday },
    { name: t.demoNeighbourHome, when: t.when3DaysAgo },
  ];

  return (
    <div className="hd-fade-up space-y-5">
      <PageHead eyebrow="Hotspot De" title={t.navUsage} subtitle={t.heroUsageSub} icon={BarChart3}
        right={loggedIn ? undefined : <DemoBadge label={t.demoWord} />} />
      <RoleGate>

      {loggedIn ? (
        <>
          {state.kind === "loading" && (
            <Card>
              <p className="text-sm font-semibold text-ink/60">{t.loadingYourPack}</p>
              <Skeleton className="mt-3 h-24 w-full" />
              <Skeleton className="mt-3 h-4 w-2/3" />
            </Card>
          )}

          {state.kind === "error" && (
            <Card>
              <p className="text-sm leading-relaxed text-ink/70">{t.summaryError}</p>
              <PillButton type="button" onClick={retry} className="mt-4">{t.tryAgain}</PillButton>
            </Card>
          )}

          {state.kind === "ready" && state.summary.recent.length === 0 && (
            <Card>
              <h2 className="font-bold">{t.usageEmptyTitle}</h2>
              <p className="mt-1 text-sm leading-relaxed text-ink/60">{t.noPackYetText}</p>
              <PillLink href="/packs" className="mt-4">{t.buyPackCta}</PillLink>
            </Card>
          )}

          {state.kind === "ready" && state.summary.recent.length > 0 && (() => {
            const s = state.summary;
            const total14 = s.last14.reduce((a, d) => a + d.bytesUsed, 0);
            const payments = s.recent.filter((r) => r.amountInr > 0);
            const places = [...new Map(s.recent.filter((r) => r.location)
              .map((r) => [r.location as string, r])).values()];
            return (
              <>
                <Card>
                  <Eyebrow>{t.dataLast14}</Eyebrow>
                  <p className="mt-1 text-2xl font-bold tracking-tight">{formatBytes(total14)}</p>
                  <div className="mt-4">
                    <BarChart values={s.last14.map((d) => d.bytesUsed)} labels={[t.daysAgo14, t.daysAgo7, t.today]} />
                  </div>
                  {total14 === 0 && <p className="mt-3 text-xs text-ink/50">{t.dataCountingNote}</p>}
                </Card>

                <Card>
                  <h2 className="font-bold">{t.recentPacks}</h2>
                  <ul className="mt-1 divide-y divide-appbg">
                    {s.recent.map((r, i) => (
                      <Row key={r.createdAt + i} Icon={Package} name={packName(t, r)}
                        when={formatDateTime(r.startedAt ?? r.createdAt)}
                        right={formatBytes(r.bytesUsed)}
                        status={r.status === "active" ? t.statusActive : t.statusEnded}
                        statusActive={r.status === "active"} />
                    ))}
                  </ul>
                </Card>

                {payments.length > 0 && (
                  <Card>
                    <h2 className="font-bold">{t.recentPayments}</h2>
                    <ul className="mt-1 divide-y divide-appbg">
                      {payments.map((r, i) => (
                        <Row key={r.createdAt + i} Icon={ReceiptIndianRupee} name={packName(t, r)}
                          when={`${formatDateTime(r.startedAt ?? r.createdAt)} · UPI`}
                          right={`₹${r.amountInr}`}
                          status={r.paid ? t.statusPaid : undefined} statusActive={r.paid} />
                      ))}
                    </ul>
                  </Card>
                )}

                {places.length > 0 && (
                  <Card>
                    <h2 className="font-bold">{t.placesUsed}</h2>
                    <ul className="mt-1 divide-y divide-appbg">
                      {places.map((r) => (
                        <Row key={r.location as string} Icon={MapPin} name={r.location as string}
                          when={formatDateTime(r.startedAt ?? r.createdAt)} />
                      ))}
                    </ul>
                  </Card>
                )}
              </>
            );
          })()}
        </>
      ) : (
        <>
          <Card>
            <h2 className="font-bold">{t.usageEmptyTitle}</h2>
            <p className="mt-1 text-sm leading-relaxed text-ink/60">{t.usageEmptyText}</p>
            <PillLink href="/packs" className="mt-4">{t.buyPackCta}</PillLink>
            <p className="mt-3 text-xs text-ink/50">{t.sampleBelow}</p>
          </Card>

          <Card>
            <div className="flex items-start justify-between gap-3">
              <div>
                <Eyebrow>{t.dataLast14}</Eyebrow>
                <p className="mt-1 text-2xl font-bold tracking-tight">{D.usageTotal}</p>
              </div>
              <DemoBadge label={t.demoWord} />
            </div>
            <div className="mt-4">
              <BarChart values={D.usage14d} labels={[t.daysAgo14, t.daysAgo7, t.today]} />
            </div>
          </Card>

          <Card>
            <h2 className="font-bold">{t.recentPacks}</h2>
            <ul className="mt-1 divide-y divide-appbg">
              {demoPacks.map((p) => <Row key={p.name + p.when} Icon={Package} name={p.name} when={p.when} right={p.right} status={p.status} statusActive={p.statusActive} />)}
            </ul>
          </Card>

          <Card>
            <h2 className="font-bold">{t.recentPayments}</h2>
            <ul className="mt-1 divide-y divide-appbg">
              {demoPayments.map((p) => <Row key={p.name + p.when} Icon={ReceiptIndianRupee} name={p.name} when={p.when} right={p.right} status={p.status} statusActive={p.statusActive} />)}
            </ul>
          </Card>

          <Card>
            <h2 className="font-bold">{t.placesUsed}</h2>
            <ul className="mt-1 divide-y divide-appbg">
              {demoPlaces.map((p) => <Row key={p.name} Icon={MapPin} name={p.name} when={p.when} />)}
            </ul>
          </Card>

          <p className="px-1 text-xs leading-relaxed text-ink/50">{t.usageDemoNote}</p>
        </>
      )}
      </RoleGate>
    </div>
  );
}
