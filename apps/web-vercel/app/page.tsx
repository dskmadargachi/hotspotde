import Link from "next/link";
const packs = [
  { name: "Free Trial", price: "₹0", detail: "15 minutes, once a day" },
  { name: "1 Hour", price: "₹5", detail: "Perfect for forms, tickets & calls", popular: true },
  { name: "1 Day", price: "₹10", detail: "Full day of unlimited browsing" },
];
export default function Home() {
  return (
    <div className="space-y-10 pt-6">
      <section className="rounded-3xl bg-leaf-700 px-6 py-10 text-white sm:px-10">
        <p className="text-sm font-semibold uppercase tracking-wide text-marigold-400">Community Wi-Fi · PM-WANI</p>
        <h1 className="mt-2 max-w-2xl text-3xl font-bold leading-tight sm:text-5xl">Mohalle ka internet, mohalle ke liye.</h1>
        <p className="mt-3 max-w-xl text-white/85">Neighbours share their broadband as a Hotspot De access point. Guests log in with a WhatsApp OTP and pay tiny UPI micro-packs. Hosts earn 30% of every pack.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/login" className="rounded-xl bg-marigold-500 px-5 py-3 font-semibold text-white">Connect as Guest</Link>
          <Link href="/host" className="rounded-xl bg-white px-5 py-3 font-semibold text-leaf-700">Become a Host</Link>
        </div>
      </section>
      <section aria-label="Packs" className="grid gap-4 sm:grid-cols-3">
        {packs.map((p) => (
          <article key={p.name} className={`rounded-2xl bg-white p-5 shadow-sm ring-1 ${p.popular ? "ring-2 ring-marigold-500" : "ring-black/5"}`}>
            {p.popular && <p className="text-xs font-bold uppercase text-marigold-500">Most popular</p>}
            <h2 className="mt-1 font-semibold">{p.name}</h2>
            <p className="mt-2 text-3xl font-bold text-leaf-700">{p.price}</p>
            <p className="mt-1 text-sm text-ink/60">{p.detail}</p>
          </article>
        ))}
      </section>
      <section className="grid gap-4 sm:grid-cols-3">
        {[["1. Connect","Join the “Hotspot De” Wi-Fi — the login page opens automatically."],
          ["2. WhatsApp OTP","Enter your mobile number; we send a 6-digit OTP on WhatsApp. No app needed."],
          ["3. Pay & browse","Pick a pack, pay by UPI, and you are online instantly."]].map(([t,d]) => (
          <article key={t} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5"><h2 className="font-semibold">{t}</h2><p className="mt-1 text-sm text-ink/60">{d}</p></article>
        ))}
      </section>
      <section className="rounded-2xl bg-leaf-50 p-6 ring-1 ring-leaf-100">
        <h2 className="text-xl font-bold">Hosts: earn from your spare broadband</h2>
        <p className="mt-1 max-w-2xl text-sm text-ink/70">Keep 30% of every guest pack, paid monthly to your UPI. You control sharing hours and speed limits, guests are fully isolated from your home network, and guest identities are anonymised in your dashboard.</p>
        <Link href="/host" className="mt-4 inline-block rounded-xl bg-leaf-600 px-5 py-2.5 font-semibold text-white">Open Host Dashboard</Link>
      </section>
    </div>
  );
}
