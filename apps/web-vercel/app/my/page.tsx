import { Gauge, MapPin, Timer } from "lucide-react";
import { Card, DarkCard, DemoBadge, Eyebrow, PageHead, PillLink, ProgressRing, StatTile } from "@/components/ui";
import { DEMO_GUEST as D } from "@/lib/demo";

export default function MyWifiPage() {
  const p = D.currentPack;
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Welcome" title="My Wi-Fi" right={<DemoBadge />} />

      <Card>
        <DemoBadge />
        <p className="mt-2 text-sm font-medium">This is a demo dashboard</p>
        <p className="mt-0.5 text-sm text-ink/55">Log in with your number at a Hotspot De Wi-Fi to see your real pack here.</p>
        <PillLink href="/login" className="mt-4">Log in with number</PillLink>
      </Card>

      <DarkCard>
        <div className="flex items-start justify-between">
          <Eyebrow dark>Current pack</Eyebrow>
          <span className="flex items-center gap-1.5 rounded-full bg-leaf-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Active
          </span>
        </div>
        <h2 className="mt-2 text-xl font-bold tracking-tight">{p.name}</h2>
        <div className="mt-4 flex items-center gap-5">
          <ProgressRing pct={p.ringPct} label={p.timeLeft} sub="Time left" />
          <div className="min-w-0 flex-1">
            <Eyebrow dark>Data used</Eyebrow>
            <p className="mt-1 text-2xl font-bold tracking-tight">{p.dataUsed}</p>
            <p className="text-xs text-white/50">of {p.dataTotal}</p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuenow={p.dataPct} aria-valuemin={0} aria-valuemax={100} aria-label="Data used">
              <div className="h-full rounded-full bg-accent" style={{ width: `${p.dataPct}%` }} />
            </div>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-white/10 pt-4 text-sm">
          <div><dt className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-white/45"><Gauge size={12} aria-hidden /> Speed</dt><dd className="mt-1 font-semibold">{p.speed}</dd></div>
          <div><dt className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-white/45"><MapPin size={12} aria-hidden /> Location</dt><dd className="mt-1 font-semibold">{p.location}</dd></div>
          <div><dt className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-white/45"><Timer size={12} aria-hidden /> Ends</dt><dd className="mt-1 font-semibold">{p.ends}</dd></div>
        </dl>
      </DarkCard>

      <section aria-label="Last 30 days">
        <h2 className="mb-3 text-sm font-bold">Last 30 days <span className="font-medium text-ink/45">(demo)</span></h2>
        <div className="grid grid-cols-2 gap-3">
          <StatTile label="Sessions" value={D.last30.sessions} />
          <StatTile label="Data" value={D.last30.data} />
          <StatTile label="Minutes" value={D.last30.minutes} />
          <StatTile label="Spent" value={D.last30.spent} />
        </div>
      </section>

      <Card>
        <h2 className="font-bold">How to connect</h2>
        <ol className="mt-3 space-y-3 text-sm leading-relaxed text-ink/70">
          {[
            "Join the “Hotspot De” Wi-Fi at the shop or host home.",
            "The sign-in page opens by itself — if not, open any website.",
            "Already bought a pack? Log in with your number and you are online. If not, buy one right there.",
          ].map((step, i) => (
            <li key={step} className="flex gap-3">
              <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-coal text-xs font-bold text-white">{i + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
