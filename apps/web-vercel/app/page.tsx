"use client";
import Link from "next/link";
import { BadgeIndianRupee, MessageCircle, ShieldCheck, Store, TrendingUp, Users, Wallet, Wifi } from "lucide-react";
import { Card, DarkCard, Eyebrow, PillLink } from "@/components/ui";
import { useLang } from "@/components/LanguageProvider";
import { fmt } from "@/lib/i18n";
import { CountUp, Reveal } from "@/components/motion";

/** Decorative Wi-Fi signal arcs radiating from a corner dot. */
function SignalArcs({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden className={className} fill="none">
      {[18, 36, 54, 72, 90, 108].map((r, i) => (
        <circle key={r} cx="120" cy="0" r={r} stroke="currentColor" strokeWidth="7"
          opacity={1 - r / 140} className="hd-arc" style={{ animationDelay: `${i * 0.28}s` }} />
      ))}
      <circle cx="120" cy="0" r="6" fill="currentColor" />
    </svg>
  );
}

export default function Home() {
  const { t } = useLang();
  const packs = [
    { name: t.free, price: "₹0", detail: t.packFreeDetail },
    { name: t.hour, price: "₹5", detail: t.packHourDetail, popular: true },
    { name: t.day, price: "₹10", detail: t.packDayDetail },
  ];
  const steps = [
    { Icon: Wifi, title: t.step1Title, text: t.step1Text },
    { Icon: MessageCircle, title: t.step2Title, text: t.step2Text },
    { Icon: BadgeIndianRupee, title: t.step3Title, text: t.step3Text },
  ];
  const trustChips = [
    { Icon: MessageCircle, label: t.heroChipOtp },
    { Icon: BadgeIndianRupee, label: t.heroChipShare },
    { Icon: Wallet, label: t.heroChipUpi },
  ];
  const heroParts = fmt(t.heroText, { share: "30%" }).split("30%");
  return (
    <div className="space-y-5">
      {/* ---------------------------------------------------------- hero */}
      <section className="hd-fade-up relative overflow-hidden rounded-[2rem] bg-white p-5 shadow-card">
        <SignalArcs className="pointer-events-none absolute -right-6 -top-6 h-36 w-36 text-leaf-100" />
        <div className="relative">
          <div>
            <div className="min-w-0">
              <Eyebrow>{t.tagline}</Eyebrow>
              <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-leaf-700">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-leaf-500 opacity-60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-leaf-600" />
                </span>
                {t.sharingOn}
              </p>
            </div>
          </div>

          <h1 className="mt-4 max-w-[15ch] text-[34px] font-extrabold leading-[1.12] tracking-tight">
            {t.heroTitleA}{" "}
            <span className="relative whitespace-nowrap text-leaf-600">
              {t.heroTitleB}
              <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden className="absolute -bottom-1 left-0 h-2 w-full">
                <path d="M2 6 Q 50 0 98 5" fill="none" stroke="#22c55e" strokeWidth="3" strokeLinecap="round" opacity="0.45" />
              </svg>
            </span>
          </h1>
          <p className="mt-3 max-w-[40ch] text-[15px] leading-relaxed text-ink/60">
            {heroParts[0]}<span className="font-bold text-ink">30%</span>{heroParts.slice(1).join("30%")}
          </p>

          <ul className="mt-4 flex flex-wrap gap-2">
            {trustChips.map(({ Icon, label }) => (
              <li key={label} className="group flex items-center gap-1.5 rounded-full bg-leaf-50 px-3 py-1.5 text-xs font-bold text-leaf-700 transition hover:bg-leaf-100">
                <Icon size={14} aria-hidden className="hd-icon-wiggle" /> {label}
              </li>
            ))}
          </ul>

          <div className="mt-5 space-y-2.5">
            <PillLink href="/host">{t.heroHostCta}</PillLink>
            <PillLink href="/login" className="!bg-white !text-coal ring-1 ring-black/10">{t.heroGuestCta}</PillLink>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            {packs.map((p) => (
              <Link
                key={p.name}
                href="/packs"
                className={`hd-tap rounded-2xl p-3 text-center transition hover:-translate-y-1 hover:shadow-card ${
                  p.popular ? "bg-coal text-white shadow-card" : "bg-appbg text-ink ring-1 ring-black/5"
                }`}
              >
                <span className={`block text-[10px] font-bold uppercase tracking-wider ${p.popular ? "text-emerald-300" : "text-ink/45"}`}>
                  {p.name}
                </span>
                <span className="mt-0.5 block text-xl font-extrabold leading-none tracking-tight">{p.price}</span>
                <span className={`mt-1 block text-[10px] leading-snug ${p.popular ? "text-white/60" : "text-ink/50"}`}>
                  {p.detail}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------- demo earnings card */}
      <Reveal><DarkCard className="relative overflow-hidden !p-5">
        <SignalArcs className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 text-white/10" />
        <div className="relative">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">{t.demoEarningsMonth}</p>
              <p className="mt-1.5 text-[34px] font-extrabold leading-none tracking-tight"><CountUp value={1180} prefix="₹" /></p>
            </div>
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-leaf-600 px-2.5 py-1 text-[11px] font-bold text-white">
              <TrendingUp size={13} aria-hidden className="hd-bob" /> {t.todayChip}
            </span>
          </div>
          <svg viewBox="0 0 100 28" className="mt-3 h-9 w-full" preserveAspectRatio="none" aria-hidden>
            <defs>
              <linearGradient id="hero-trend-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#22c55e" stopOpacity="0.35" />
                <stop offset="1" stopColor="#22c55e" stopOpacity="0" />
              </linearGradient>
            </defs>
            <polygon points="0,22 18,18 36,20 54,12 72,14 100,5 100,28 0,28" fill="url(#hero-trend-fill)" />
            <polyline points="0,22 18,18 36,20 54,12 72,14 100,5" fill="none" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" className="hd-draw" style={{ ["--hd-dash" as string]: 160 }} />
          </svg>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/10 pt-3.5">
            <div>
              <p className="flex items-center gap-1.5 text-base font-extrabold leading-none"><Users size={15} className="text-emerald-300" aria-hidden /> 3</p>
              <p className="mt-1 text-[10px] text-white/50">{t.guestsNow}</p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-base font-extrabold leading-none"><Wifi size={15} className="text-emerald-300" aria-hidden /> 42 GB</p>
              <p className="mt-1 text-[10px] text-white/50">{t.sharedData}</p>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-base font-extrabold leading-none"><Wallet size={15} className="text-emerald-300" aria-hidden /> UPI</p>
              <p className="mt-1 text-[10px] text-white/50">{t.upiPayout}</p>
            </div>
          </div>
        </div>
      </DarkCard></Reveal>

      <Reveal delay={60}><Card>
        <h2 className="text-lg font-extrabold tracking-tight">{t.howItWorks}</h2>
        <ol className="mt-4 space-y-4">
          {steps.map(({ Icon, title, text }, i) => (
            <li key={title} className="flex gap-3.5">
              <span aria-hidden className="group grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-leaf-50 text-leaf-600"><Icon size={19} className={i === 0 ? "hd-arc" : "hd-icon-wiggle"} /></span>
              <div>
                <p className="text-sm font-bold">{i + 1}. {title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-ink/60">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card></Reveal>

      <Reveal delay={60}><section aria-label={t.packsHeading} className="space-y-3">
        <h2 className="text-lg font-extrabold tracking-tight">{t.packsHeading}</h2>
        {packs.map((p) => (
          <Card key={p.name} className="!p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-bold">{p.name}{p.popular && <span className="ml-2 rounded-full bg-leaf-50 px-2 py-0.5 text-[11px] font-bold text-leaf-600">{t.mostPopular}</span>}</h3>
                <p className="mt-0.5 text-sm text-ink/55">{p.detail}</p>
              </div>
              <p className="text-2xl font-extrabold tracking-tight">{p.price}</p>
            </div>
          </Card>
        ))}
        <PillLink href="/packs">{t.seeAllPacks}</PillLink>
      </section></Reveal>

      <Reveal delay={60}><DarkCard>
        <span aria-hidden className="hd-float-slow grid h-11 w-11 place-items-center rounded-2xl bg-white/10 text-white"><Store size={20} /></span>
        <h2 className="mt-3 text-lg font-extrabold tracking-tight">{t.hostPitchTitle}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-white/70">{t.hostPitchText}</p>
        <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
          <ShieldCheck size={15} aria-hidden /> {t.hostPitchTrust}
        </p>
        <PillLink href="/host" light className="mt-4">{t.openHostDashboard}</PillLink>
      </DarkCard></Reveal>
    </div>
  );
}
