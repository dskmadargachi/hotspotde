import { Card, PageHead, PillLink } from "@/components/ui";

const PACKS = [
  { name: "Free Trial", price: "₹0", validity: "15 minutes", speed: "5 Mbps", data: "Unlimited data", devices: "1 device" },
  { name: "1 Hour", price: "₹5", validity: "1 hour", speed: "5 Mbps", data: "Unlimited data", devices: "1 device", popular: true },
  { name: "1 Day", price: "₹10", validity: "1 day", speed: "5 Mbps", data: "Unlimited data", devices: "1 device" },
];

export default function PacksPage() {
  return (
    <div className="space-y-4">
      <PageHead eyebrow="Hotspot De" title="Packs" />
      <div className="rounded-3xl bg-coal p-4 text-sm leading-relaxed text-white">
        Buy at any Hotspot De Wi-Fi — log in with your WhatsApp OTP, pay by UPI, and you are online instantly.
        Hosts earn 30% of every pack.
      </div>
      {PACKS.map((p) => (
        <Card key={p.name}>
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg font-bold tracking-tight">
              {p.name}
              {p.popular && <span className="ml-2 rounded-full bg-accent/10 px-2 py-0.5 align-middle text-[11px] font-bold text-accent">Most popular</span>}
            </h2>
            <p className="text-xl font-bold tracking-tight">{p.price}</p>
          </div>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-medium text-ink/55">
            <span>Validity: {p.validity}</span><span>{p.speed}</span><span>{p.data}</span><span>{p.devices}</span>
          </p>
          <PillLink href="/login" className="mt-4">{p.price === "₹0" ? "Start free" : `Buy · ${p.price}`}</PillLink>
        </Card>
      ))}
      <p className="px-1 text-xs leading-relaxed text-ink/50">
        Payment is by UPI (GPay, PhonePe, Paytm and other UPI apps). The free trial is available once a day.
      </p>
    </div>
  );
}
