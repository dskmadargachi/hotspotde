import { BadgeIndianRupee, MessageCircle, Store, Wifi } from "lucide-react";
import { Card, DarkCard, Eyebrow, PillLink } from "@/components/ui";

const packs = [
  { name: "Free Trial", price: "₹0", detail: "15 minutes, once a day" },
  { name: "1 Hour", price: "₹5", detail: "Perfect for forms, tickets & calls", popular: true },
  { name: "1 Day", price: "₹10", detail: "Full day of unlimited browsing" },
];
const steps = [
  { Icon: Wifi, title: "Connect", text: "Join the “Hotspot De” Wi-Fi — the login page opens automatically." },
  { Icon: MessageCircle, title: "WhatsApp OTP", text: "Enter your mobile number; we send a 6-digit OTP on WhatsApp. No app needed." },
  { Icon: BadgeIndianRupee, title: "Pay & browse", text: "Pick a pack, pay by UPI, and you are online instantly." },
];

export default function Home() {
  return (
    <div className="space-y-5">
      <div className="pt-2">
        <Eyebrow>Community Wi-Fi · PM-WANI</Eyebrow>
        <h1 className="mt-1 text-[34px] font-bold leading-[1.12] tracking-tight">Mohalle ka internet, mohalle ke liye.</h1>
      </div>

      <DarkCard>
        <Eyebrow dark>Neighbours sharing broadband</Eyebrow>
        <p className="mt-3 text-[15px] leading-relaxed text-white/85">
          Guests log in with a WhatsApp OTP and pay tiny UPI micro-packs.
          Hosts earn <span className="font-bold text-white">30% of every pack</span>, paid monthly to their UPI.
        </p>
        <div className="mt-5 space-y-2.5">
          <PillLink href="/login" light>Connect as Guest</PillLink>
          <PillLink href="/host" className="ring-1 ring-white/25">Become a Host</PillLink>
        </div>
      </DarkCard>

      <section aria-label="Packs" className="space-y-3">
        <h2 className="text-lg font-bold tracking-tight">Packs</h2>
        {packs.map((p) => (
          <Card key={p.name} className="!p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-bold">{p.name}{p.popular && <span className="ml-2 rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-bold text-accent">Most popular</span>}</h3>
                <p className="mt-0.5 text-sm text-ink/55">{p.detail}</p>
              </div>
              <p className="text-2xl font-bold tracking-tight">{p.price}</p>
            </div>
          </Card>
        ))}
        <PillLink href="/packs">See all packs</PillLink>
      </section>

      <Card>
        <h2 className="font-bold">How to connect</h2>
        <ol className="mt-4 space-y-4">
          {steps.map(({ Icon, title, text }, i) => (
            <li key={title} className="flex gap-3.5">
              <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-appbg text-coal"><Icon size={19} /></span>
              <div>
                <p className="text-sm font-bold">{i + 1}. {title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-ink/60">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <Card>
        <span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-coal text-white"><Store size={20} /></span>
        <h2 className="mt-3 text-lg font-bold tracking-tight">Hosts: earn from your spare broadband</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink/60">
          Keep 30% of every guest pack, paid monthly to your UPI. You control sharing hours and speed limits,
          guests are fully isolated from your home network, and guest identities are anonymised in your dashboard.
        </p>
        <PillLink href="/host" className="mt-4">Open Host Dashboard</PillLink>
      </Card>
    </div>
  );
}
