"use client";
import { BadgeIndianRupee, Bell, MessageCircle, ShieldCheck, Store, Users, Wifi } from "lucide-react";
import { Card, DarkCard, Eyebrow, PillLink } from "@/components/ui";
import Logo from "@/components/Logo";
import { useLang } from "@/components/LanguageProvider";
import { fmt } from "@/lib/i18n";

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
  const stats = [
    { value: "30%", label: t.statShare },
    { value: "₹5", label: t.statFrom },
    { value: t.statLoginValue, label: t.statLogin },
  ];
  const heroParts = fmt(t.heroText, { share: "30%" }).split("30%");
  return (
    <div className="space-y-5">
      <div className="pt-2 text-center">
        <div className="flex justify-center"><Logo size={56} /></div>
        <Eyebrow>{t.tagline}</Eyebrow>
        <h1 className="mx-auto mt-2 max-w-[16ch] text-[36px] font-extrabold leading-[1.15] tracking-tight">
          {t.heroTitleA} <span className="text-leaf-600">{t.heroTitleB}</span>
        </h1>
        <p className="mx-auto mt-3 max-w-[38ch] text-[15px] leading-relaxed text-ink/60">
          {heroParts[0]}<span className="font-bold text-ink">30%</span>{heroParts.slice(1).join("30%")}
        </p>
        <div className="mx-auto mt-5 max-w-sm space-y-2.5">
          <PillLink href="/host">{t.heroHostCta}</PillLink>
          <PillLink href="/login" className="!bg-white !text-coal ring-1 ring-black/10">{t.heroGuestCta}</PillLink>
        </div>
      </div>

      <div className="flex justify-center py-2" aria-hidden>
        <div className="relative w-[210px] rounded-[2rem] bg-coal p-2 shadow-card">
          <div className="rounded-[1.7rem] bg-[#eef1f6] p-3">
            <div className="rounded-2xl bg-coal p-3.5 text-white">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/50">{t.demoEarningsMonth}</p>
              <p className="mt-1 text-[26px] font-extrabold leading-none">₹1,180</p>
              <svg viewBox="0 0 100 28" className="mt-2 h-7 w-full" preserveAspectRatio="none">
                <polyline points="0,22 18,18 36,20 54,12 72,14 100,5" fill="none" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-white p-3">
                <Users size={15} className="text-leaf-600" />
                <p className="mt-1 text-lg font-extrabold leading-none">3</p>
                <p className="text-[10px] text-ink/50">{t.guestsNow}</p>
              </div>
              <div className="rounded-2xl bg-white p-3">
                <Wifi size={15} className="text-leaf-600" />
                <p className="mt-1 text-lg font-extrabold leading-none">42 GB</p>
                <p className="text-[10px] text-ink/50">{t.sharedData}</p>
              </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between rounded-2xl bg-white p-3">
              <span className="flex items-center gap-1.5 text-xs font-bold"><span className="h-2 w-2 rounded-full bg-emerald-500" /> {t.sharingOn}</span>
              <span className="grid h-6 w-6 place-items-center rounded-full bg-leaf-600 text-white"><Bell size={12} /></span>
            </div>
          </div>
          <span className="absolute -right-3 top-10 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold shadow-soft">{t.todayChip}</span>
          <span className="absolute -left-3 bottom-14 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold shadow-soft">{t.upiPayout}</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <Card key={s.label} className="!p-3.5 text-center">
            <p className="text-xl font-extrabold tracking-tight text-leaf-600">{s.value}</p>
            <p className="mt-1 text-[11px] leading-snug text-ink/55">{s.label}</p>
          </Card>
        ))}
      </div>

      <Card>
        <h2 className="text-lg font-extrabold tracking-tight">{t.howItWorks}</h2>
        <ol className="mt-4 space-y-4">
          {steps.map(({ Icon, title, text }, i) => (
            <li key={title} className="flex gap-3.5">
              <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-leaf-50 text-leaf-600"><Icon size={19} /></span>
              <div>
                <p className="text-sm font-bold">{i + 1}. {title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-ink/60">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <section aria-label={t.packsHeading} className="space-y-3">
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
      </section>

      <DarkCard>
        <span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-white/10 text-white"><Store size={20} /></span>
        <h2 className="mt-3 text-lg font-extrabold tracking-tight">{t.hostPitchTitle}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-white/70">{t.hostPitchText}</p>
        <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
          <ShieldCheck size={15} aria-hidden /> {t.hostPitchTrust}
        </p>
        <PillLink href="/host" light className="mt-4">{t.openHostDashboard}</PillLink>
      </DarkCard>
    </div>
  );
}
