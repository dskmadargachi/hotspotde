import { MapPin, Package, ReceiptIndianRupee } from "lucide-react";
import { BarChart, Card, DemoBadge, Eyebrow, PageHead } from "@/components/ui";
import { DEMO_GUEST as D } from "@/lib/demo";

function Row({ Icon, name, when, right, status }: { Icon: typeof Package; name: string; when: string; right?: string; status?: string }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-appbg text-coal"><Icon size={16} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{name}</span>
        <span className="block text-xs text-ink/50">{when}</span>
      </span>
      <span className="text-right">
        {right && <span className="block text-sm font-bold">{right}</span>}
        {status && <span className={`block text-xs font-semibold ${status === "Active" || status === "Paid" ? "text-leaf-600" : "text-ink/45"}`}>{status}</span>}
      </span>
    </li>
  );
}

export default function UsagePage() {
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Hotspot De" title="Usage" right={<DemoBadge />} />

      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <Eyebrow>Data, last 14 days (demo)</Eyebrow>
            <p className="mt-1 text-2xl font-bold tracking-tight">{D.usageTotal}</p>
          </div>
          <div className="flex gap-3 text-[11px] font-semibold text-ink/55">
            <span className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-sm bg-coal" /> Data</span>
            <span className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-3 bg-ink/45" /> Sessions</span>
          </div>
        </div>
        <div className="mt-4">
          <BarChart values={D.usage14d} labels={["14 days ago", "7 days ago", "Today"]} />
        </div>
      </Card>

      <Card>
        <h2 className="font-bold">Recent packs</h2>
        <ul className="mt-1 divide-y divide-appbg">
          {D.recentPacks.map((p) => <Row key={p.name + p.when} Icon={Package} name={p.name} when={p.when} right={p.used} status={p.status} />)}
        </ul>
      </Card>

      <Card>
        <h2 className="font-bold">Recent payments</h2>
        <ul className="mt-1 divide-y divide-appbg">
          {D.recentPayments.map((p) => <Row key={p.name + p.when} Icon={ReceiptIndianRupee} name={p.name} when={p.when} right={p.amount} status={p.status} />)}
        </ul>
      </Card>

      <Card>
        <h2 className="font-bold">Places you used</h2>
        <ul className="mt-1 divide-y divide-appbg">
          {D.places.map((p) => <Row key={p.name} Icon={MapPin} name={p.name} when={p.when} />)}
        </ul>
      </Card>

      <p className="px-1 text-xs leading-relaxed text-ink/50">
        Demo figures shown until guest accounts are live. Your real usage will appear here after you log in with your number.
      </p>
    </div>
  );
}
