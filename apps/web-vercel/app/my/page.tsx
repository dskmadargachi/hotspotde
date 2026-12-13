"use client";
import { Gauge, MapPin, Timer, Wifi } from "lucide-react";
import RoleGate from "@/components/RoleGate";
import { Card, DarkCard, Eyebrow, PageHead, PillButton, PillLink, ProgressRing, StatTile } from "@/components/ui";
import { Skeleton } from "@/components/motion";
import { useLang } from "@/components/LanguageProvider";
import { useRole } from "@/components/RoleProvider";
import { fmt, type Dict } from "@/lib/i18n";
import { formatBytes, formatDateTime, formatTimeLeft, useGuestSummary, type GuestPackSession } from "@/lib/guest";
import { Reveal } from "@/components/motion";

function packName(t: Dict, s: GuestPackSession): string {
  if (s.packId === "trial10") return t.free;
  if (s.packId === "gb1") return `${t.gb1} · ₹5`;
  if (s.packId === "gb2") return `${t.gb2} · ₹10`;
  if (s.packId === "gb3") return `${t.gb3} · ₹15`;
  if (s.packId === "gb10") return `${t.gb10} · ₹45`;
  return s.packLabel; // legacy pack rows keep their old label
}

export default function MyWifiPage() {
  const { t } = useLang();
  const { guestSession } = useRole();
  const { state, retry } = useGuestSummary();
  const loggedIn = !!guestSession;
  return (
    <div className="hd-fade-up space-y-5">
      <PageHead eyebrow={t.welcomeEyebrow} title={t.navMy} subtitle={t.heroMySub} icon={Wifi} />
      <RoleGate>

      {loggedIn ? (
        <>
          <Card>
            <p className="text-sm font-bold">{fmt(t.loggedInAs, { phone: `+91 ${guestSession.phone.slice(0, 2)}•••••${guestSession.phone.slice(-3)}` })}</p>
            <p className="mt-0.5 text-sm text-ink/55">{t.guestSessionKept}</p>
          </Card>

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

          {state.kind === "ready" && !state.summary.current && (
            <Card>
              <h2 className="font-bold">{t.notLoggedInTitle}</h2>
              <p className="mt-1 text-sm leading-relaxed text-ink/60">
                {state.summary.recent.length ? t.packEndedNote : t.noPackYetText}
              </p>
              <ol className="mt-3 space-y-2 text-sm text-ink/70">
                {[t.connectStep1, t.connectStep2, t.connectStep3].map((step, i) => (
                  <li key={step} className="flex gap-2.5"><span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-coal text-xs font-bold text-white">{i + 1}</span><span>{step}</span></li>
                ))}
              </ol>
              <PillLink href="/packs" className="mt-4">{t.buyPackCta}</PillLink>
            </Card>
          )}

          {state.kind === "ready" && state.summary.current && (() => {
            const c = state.summary.current;
            const pct = c.dataLimitBytes
              ? Math.min(100, Math.round(((c.bytesLeft ?? 0) / c.dataLimitBytes) * 100))
              : c.durationSec ? Math.min(100, Math.round((c.secondsRemaining / c.durationSec) * 100)) : 0;
            return (
              <DarkCard>
                <div className="flex items-start justify-between">
                  <Eyebrow dark>{t.currentPack}</Eyebrow>
                  <span className="flex items-center gap-1.5 rounded-full bg-leaf-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                    <span aria-hidden className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-70" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-300" /></span> {t.active}
                  </span>
                </div>
                <h2 className="mt-2 text-xl font-bold tracking-tight">{packName(t, c)}</h2>
                <div className="mt-4 flex items-center gap-5">
                  <ProgressRing pct={pct} label={c.bytesLeft !== null ? formatBytes(c.bytesLeft) : formatTimeLeft(c.secondsRemaining)} sub={c.bytesLeft !== null ? t.dataLeft : t.timeLeft} />
                  <div className="min-w-0 flex-1">
                    <Eyebrow dark>{t.dataUsed}</Eyebrow>
                    <p className="mt-1 text-2xl font-bold tracking-tight">{formatBytes(c.bytesUsed)}</p>
                    <p className="text-xs text-white/50">{c.dataLimitBytes ? fmt(t.ofTotal, { total: formatBytes(c.dataLimitBytes) }) : t.trialValidity} · {t.timeLeft}: {formatTimeLeft(c.secondsRemaining)}</p>
                    {c.bytesUsed === 0 && <p className="mt-2 text-xs text-white/45">{t.dataCountingNote}</p>}
                  </div>
                </div>
                <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-white/10 pt-4 text-sm">
                  <div><dt className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-white/45"><Gauge size={12} aria-hidden /> {t.speed}</dt><dd className="mt-1 font-semibold">{c.downloadKbps ? `${Math.round(c.downloadKbps / 1024)} Mbps` : "—"}</dd></div>
                  <div><dt className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-white/45"><MapPin size={12} aria-hidden /> {t.location}</dt><dd className="mt-1 font-semibold">{c.location ?? "Hotspot De"}</dd></div>
                  <div><dt className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-white/45"><Timer size={12} aria-hidden /> {t.ends}</dt><dd className="mt-1 font-semibold">{formatDateTime(c.expiresAt)}</dd></div>
                </dl>
              </DarkCard>
            );
          })()}

          {state.kind === "ready" && state.summary.recent.length > 0 && (
            <Reveal><section aria-label={t.last30Days}>
              <h2 className="mb-3 text-sm font-bold">{t.last30Days}</h2>
              <div className="grid grid-cols-2 gap-3">
                <StatTile label={t.sessions} value={String(state.summary.totals30.sessions)} />
                <StatTile label={t.data} value={formatBytes(state.summary.totals30.bytesUsed)} />
                <StatTile label={t.minutesWord} value={String(state.summary.totals30.minutes)} />
                <StatTile label={t.spent} value={`₹${state.summary.totals30.spentInr}`} />
              </div>
            </section></Reveal>
          )}

          {state.kind === "ready" && state.summary.current && (
            <PillLink href="/packs">{t.buyPackCta}</PillLink>
          )}
        </>
      ) : (
        <>
          <Card>
            <h2 className="font-bold">{t.notLoggedInTitle}</h2>
            <p className="mt-1 text-sm leading-relaxed text-ink/60">{t.notLoggedInText}</p>
            <ol className="mt-3 space-y-2 text-sm text-ink/70">
              {[t.connectStep1, t.connectStep2, t.connectStep3].map((step, i) => (
                <li key={step} className="flex gap-2.5"><span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-coal text-xs font-bold text-white">{i + 1}</span><span>{step}</span></li>
              ))}
            </ol>
            <PillLink href="/packs" className="mt-4">{t.buyPackCta}</PillLink>
          </Card>
        </>
      )}
      </RoleGate>
    </div>
  );
}
