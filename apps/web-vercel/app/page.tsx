"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, BadgeIndianRupee, Check, EyeOff, Gauge, MessageCircle, PlugZap, ShieldCheck, SlidersHorizontal, Store, TrendingUp, Users, Wallet, Wifi } from "lucide-react";
import { Card, DarkCard, PillLink } from "@/components/ui";
import { useRole } from "@/components/RoleProvider";
import { Skeleton } from "@/components/motion";
import { useLang } from "@/components/LanguageProvider";
import { CountUp, Reveal } from "@/components/motion";

export default function Home() {
  const { t } = useLang();
  const { role, guestPhone } = useRole();
  const packs = [
    { name: t.free, price: "₹0", detail: t.packFreeDetail, forWho: t.packForWhoFree },
    { name: t.hour, price: "₹5", detail: t.packHourDetail, forWho: t.packForWhoHour, popular: true },
    { name: t.day, price: "₹10", detail: t.packDayDetail, forWho: t.packForWhoDay },
  ];
  const [mode, setMode] = useState<"share" | "connect">("connect");
  const [guests, setGuests] = useState(20);
  const [price, setPrice] = useState(10);
  const [days, setDays] = useState(26);
  const estimate = Math.round(guests * price * days * 0.3);
  const steps = mode === "share" ? [
    { Icon: PlugZap, title: t.shareStep1T, text: t.shareStep1X },
    { Icon: SlidersHorizontal, title: t.shareStep2T, text: t.shareStep2X },
    { Icon: BadgeIndianRupee, title: t.shareStep3T, text: t.shareStep3X },
  ] : [
    { Icon: Wifi, title: t.connectStep1T, text: t.connectStep1X },
    { Icon: MessageCircle, title: t.connectStep2T, text: t.connectStep2X },
    { Icon: Wallet, title: t.connectStep3T, text: t.connectStep3X },
  ];
  return (
    <div className="space-y-5">
      {/* ---------------------------------------------------------- hero
          Simple light hero (reference style): small tagline, big bold
          black headline, grey subtext, black pill CTA + white pill
          secondary, plain checkmark row, white pack tiles. */}
      <section className="hd-fade-up px-1 pt-3">
        <p className="inline-flex items-center gap-2 rounded-full bg-white py-1.5 pl-2 pr-3.5 text-[13px] font-semibold text-ink/80 shadow-soft">
          <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-leaf-50"><span className="h-2.5 w-2.5 rounded-full bg-leaf-500" /></span>
          {t.heroBadge}
        </p>
        <h1 className="mt-3 max-w-[15ch] text-[38px] font-extrabold leading-[1.08] tracking-tight text-ink">
          {t.heroTitleA} <span className="bg-gradient-to-r from-sky-500 via-violet-500 to-rose-500 bg-clip-text text-transparent">{t.heroTitleB}</span>
        </h1>
        <p className="mt-3 max-w-[42ch] text-[15px] leading-relaxed text-ink/60">{t.heroPlain}</p>

        {/* One role at a time: signed-in host/admin never sees guest CTAs. */}
        <div className="mt-5 space-y-2.5">
          {role === null ? (
            <div aria-busy="true" aria-label={t.loading} className="space-y-2.5">
              <Skeleton className="h-[52px] !rounded-full" /><Skeleton className="h-[52px] !rounded-full" />
            </div>
          ) : role === "admin" ? (
            <>
              <PillLink href="/admin">{t.goAdminPanel}</PillLink>
              <PillLink href="/host" light>{t.goDashboard}</PillLink>
            </>
          ) : role === "host" ? (
            <PillLink href="/host">{t.goDashboard}</PillLink>
          ) : (
            <>
              <Link href={guestPhone ? "/my" : "/login"} className="hd-tap block rounded-3xl bg-coal p-4 text-white shadow-card transition hover:bg-black">
                <span className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-3"><span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15"><Wifi size={20} /></span>
                  <span><span className="block text-base font-extrabold">{guestPhone ? t.navMy : t.needWifiCta}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-white/65">{t.choiceGuestDesc}</span></span></span>
                  <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-coal"><ArrowRight size={17} strokeWidth={2.4} /></span>
                </span>
              </Link>
              <Link href="/host" className="hd-tap block rounded-3xl bg-white p-4 shadow-soft ring-1 ring-black/5 transition hover:-translate-y-0.5">
                <span className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-3"><span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-coal text-white"><Store size={20} /></span>
                  <span><span className="block text-base font-extrabold">{t.shareWifiCta}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-ink/55">{t.choiceShareDesc}</span></span></span>
                  <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-coal text-white"><ArrowRight size={17} strokeWidth={2.4} /></span>
                </span>
              </Link>
            </>
          )}
        </div>

      </section>

      <Reveal delay={60}><section className="px-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink/40">{t.howItWorks}</p>
        <h2 className="mt-1 text-[28px] font-extrabold leading-tight tracking-tight">{t.startThreeSteps}</h2>
        <div role="tablist" aria-label={t.howItWorks} className="mt-4 flex rounded-full bg-ink/5 p-1">
          {([["connect", t.iConnect], ["share", t.iShare]] as const).map(([m, label]) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
              className={`hd-tap flex-1 rounded-full py-2.5 text-sm font-bold transition ${mode === m ? "bg-coal text-white shadow-soft" : "text-ink/60"}`}>{label}</button>
          ))}
        </div>
        <ol key={mode} className="mt-4 space-y-3">
          {steps.map(({ Icon, title, text }, i) => (
            <li key={title}><Card className="!p-4">
              <div className="flex items-start gap-3.5">
                <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-coal text-white"><Icon size={20} /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold tracking-widest text-ink/40">0{i + 1}</p>
                  <p className="font-bold">{title}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-ink/60">{text}</p>
                  <div aria-hidden className="mt-3 h-1 overflow-hidden rounded-full bg-ink/10">
                    <div className="h-full rounded-full bg-coal" style={{ width: `${((i + 1) / 3) * 100}%` }} />
                  </div>
                </div>
              </div>
            </Card></li>
          ))}
        </ol>
      </section></Reveal>

      {(role === "guest" || role === null) && <Reveal delay={60}><section aria-label={t.packsHeading} className="space-y-3">
        <h2 className="text-lg font-extrabold tracking-tight">{t.packsHeading}</h2>
        {packs.map((p) => (
          <Card key={p.name} className="!p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-bold">{p.name}{p.popular && <span className="ml-2 rounded-full bg-leaf-50 px-2 py-0.5 text-[11px] font-bold text-leaf-600">{t.mostPopular}</span>}</h3>
                <p className="mt-0.5 text-sm text-ink/55">{p.detail}</p><p className="mt-0.5 text-[13px] text-ink/45">{p.forWho}</p>
              </div>
              <p className="text-2xl font-extrabold tracking-tight">{p.price}</p>
            </div>
          </Card>
        ))}
        <PillLink href="/packs">{t.seeAllPacks}</PillLink>
      </section></Reveal>}

      {/* ------------------------------------------- demo earnings card */}
      <Reveal><div className="relative mx-auto max-w-[320px]">
      <span className="absolute -left-3 top-24 z-10 flex items-center gap-1.5 rounded-2xl bg-white px-3 py-2 text-xs font-bold shadow-card"><span aria-hidden className="grid h-6 w-6 place-items-center rounded-lg bg-coal text-white">₹</span>{t.todayChip}</span>
      <span className="absolute -right-3 top-44 z-10 flex items-center gap-1.5 rounded-2xl bg-white px-3 py-2 text-xs font-bold shadow-card"><Wallet size={14} aria-hidden className="text-leaf-600" />{t.payoutSent}</span>
      <span className="absolute -left-3 bottom-24 z-10 flex items-center gap-1.5 rounded-2xl bg-white px-3 py-2 text-xs font-bold shadow-card"><span aria-hidden className="h-2 w-2 rounded-full bg-leaf-500" />{t.liveGuests}</span>
      <div className="rounded-[2.4rem] bg-coal p-2 shadow-card">
      <div className="rounded-[2rem] bg-appbg px-3 pb-4 pt-2.5">
        <div aria-hidden className="mx-auto mb-3 h-5 w-24 rounded-full bg-coal" />
        <DarkCard className="!p-4">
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
        </DarkCard>
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-white p-3 shadow-soft">
          <span className="text-sm font-bold">{t.sharingOn}</span>
          <span aria-hidden className="flex h-7 w-12 items-center rounded-full bg-coal px-1"><span className="ml-auto h-5 w-5 rounded-full bg-white" /></span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-white p-3 shadow-soft"><p className="text-[10px] text-ink/50">{t.guestsNow}</p><p className="mt-0.5 text-base font-extrabold">3</p></div>
          <div className="rounded-2xl bg-white p-3 shadow-soft"><p className="text-[10px] text-ink/50">{t.sharedData}</p><p className="mt-0.5 text-base font-extrabold">42 GB</p></div>
        </div>
      </div>
      </div>
    </div></Reveal>

      <Reveal delay={60}><section className="px-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink/40">{t.calcEyebrow}</p>
        <h2 className="mt-1 text-[28px] font-extrabold leading-tight tracking-tight">{t.calcTitleA}{" "}
          <span className="bg-gradient-to-r from-sky-500 via-violet-500 to-rose-500 bg-clip-text text-transparent">{t.calcTitleB}</span></h2>
        <p className="mt-2 text-sm leading-relaxed text-ink/60">{t.calcSub}</p>
        <Card className="mt-4 space-y-6">
          {([
            [t.calcGuests, guests, setGuests, 1, 100, ""],
            [t.calcPrice, price, setPrice, 5, 50, "₹"],
            [t.calcDays, days, setDays, 1, 31, ""],
          ] as const).map(([label, value, setter, min, max, prefix]) => (
            <div key={label}>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor={`calc-${label}`} className="text-sm font-semibold text-ink/75">{label}</label>
                <span className="text-xl font-extrabold tracking-tight">{prefix}{value}</span>
              </div>
              <input id={`calc-${label}`} type="range" min={min} max={max} value={value}
                onChange={(e) => setter(Number(e.target.value))} className="mt-2 w-full" aria-label={label} />
            </div>
          ))}
          <p className="text-xs leading-relaxed text-ink/50">{t.calcNote}</p>
          <DarkCard className="!p-5">
            <p className="text-sm text-white/60">{t.calcResult}</p>
            <p className="mt-1 text-[36px] font-extrabold leading-none tracking-tight">₹{estimate.toLocaleString("en-IN")}</p>
          </DarkCard>
        </Card>
      </section></Reveal>

      <Reveal delay={60}><section className="px-1">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink/40">{t.safetyEyebrow}</p>
        <h2 className="mt-1 text-[28px] font-extrabold leading-tight tracking-tight">{t.safetyTitle}</h2>
        <div className="mt-4 space-y-3">
          {[
            { Icon: ShieldCheck, title: t.safety1T, text: t.safety1X },
            { Icon: Gauge, title: t.safety2T, text: t.safety2X },
            { Icon: EyeOff, title: t.safety3T, text: t.safety3X },
          ].map(({ Icon, title, text }) => (
            <Card key={title} className="!p-4">
              <div className="flex items-start gap-3.5">
                <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-coal text-white"><Icon size={20} /></span>
                <div><p className="font-bold">{title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-ink/60">{text}</p></div>
              </div>
            </Card>
          ))}
        </div>
        <p className="mt-3 px-1 text-xs leading-relaxed text-ink/50">{t.safetyNote}</p>
      </section></Reveal>

      <Reveal delay={60}><DarkCard className="!p-6">
        <h2 className="text-[30px] font-extrabold leading-tight tracking-tight">{t.getStartedToday}</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-white/65">{t.getStartedText}</p>
        <div className="mt-5 space-y-2.5">
          {role === "admin" ? (<>
            <PillLink href="/admin" light>{t.goAdminPanel}</PillLink>
            <PillLink href="/host" className="!bg-transparent !text-white ring-1 ring-white/35">{t.goDashboard}</PillLink>
          </>) : role === "host" ? (
            <PillLink href="/host" light>{t.goDashboard}</PillLink>
          ) : (<>
            <PillLink href={guestPhone ? "/my" : "/login"} light>{guestPhone ? t.navMy : t.needWifiCta}</PillLink>
            <PillLink href="/host" className="!bg-transparent !text-white ring-1 ring-white/35">{t.shareWifiCta}</PillLink>
          </>)}
        </div>
      </DarkCard></Reveal>
    </div>
  );
}
