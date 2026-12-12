import { BadgeIndianRupee, Bell, MessageCircle, ShieldCheck, Store, Users, Wifi } from "lucide-react";
import { Card, DarkCard, Eyebrow, PillLink } from "@/components/ui";
import Logo from "@/components/Logo";

const packs = [
  { name: "ফ্রি ট্রায়াল", price: "₹0", detail: "১৫ মিনিট, প্রতিদিন একবার" },
  { name: "১ ঘণ্টা", price: "₹5", detail: "ফর্ম, টিকিট আর কলের জন্য পারফেক্ট", popular: true },
  { name: "১ দিন", price: "₹10", detail: "সারাদিন আনলিমিটেড ব্রাউজিং" },
];
const steps = [
  { Icon: Wifi, title: "কানেক্ট করুন", text: "“Hotspot De” Wi-Fi-তে জয়েন করুন — লগইন পেজ নিজে থেকেই খুলবে।" },
  { Icon: MessageCircle, title: "WhatsApp OTP", text: "মোবাইল নম্বর দিন; WhatsApp-এ ৬-সংখ্যার OTP আসবে। কোনো অ্যাপ লাগবে না।" },
  { Icon: BadgeIndianRupee, title: "UPI পেমেন্ট ও ব্রাউজ", text: "প্যাক বেছে UPI দিয়ে পেমেন্ট করুন, সঙ্গে সঙ্গে অনলাইন।" },
];
const stats = [
  { value: "30%", label: "প্রতি প্যাকে হোস্টের আয়" },
  { value: "₹5", label: "থেকে প্যাক শুরু" },
  { value: "1 মিনিট", label: "লগইন থেকে অনলাইন" },
];

export default function Home() {
  return (
    <div className="space-y-5">
      <div className="pt-2 text-center">
        <div className="flex justify-center"><Logo size={56} /></div>
        <Eyebrow>Community Wi-Fi · PM-WANI</Eyebrow>
        <h1 className="mx-auto mt-2 max-w-[16ch] text-[36px] font-extrabold leading-[1.15] tracking-tight">
          আপনার Wi-Fi শেয়ার করুন, <span className="text-leaf-600">আয় করুন</span>
        </h1>
        <p className="mx-auto mt-3 max-w-[38ch] text-[15px] leading-relaxed text-ink/60">
          প্রতিবেশীরা WhatsApp OTP দিয়ে লগইন করে ছোট্ট UPI প্যাকে ইন্টারনেট ব্যবহার করবেন,
          আর আপনি পাবেন প্রতি প্যাকের <span className="font-bold text-ink">30%</span> — প্রতি মাসে সরাসরি আপনার UPI-তে।
        </p>
        <div className="mx-auto mt-5 max-w-sm space-y-2.5">
          <PillLink href="/host">মালিক লগইন / হোস্ট হোন</PillLink>
          <PillLink href="/login" className="!bg-white !text-coal ring-1 ring-black/10">অতিথি হিসেবে কানেক্ট করুন</PillLink>
        </div>
      </div>

      <div className="flex justify-center py-2" aria-hidden>
        <div className="relative w-[210px] rounded-[2rem] bg-coal p-2 shadow-card">
          <div className="rounded-[1.7rem] bg-[#eef1f6] p-3">
            <div className="rounded-2xl bg-coal p-3.5 text-white">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/50">এই মাসের আয় (ডেমো)</p>
              <p className="mt-1 text-[26px] font-extrabold leading-none">₹1,180</p>
              <svg viewBox="0 0 100 28" className="mt-2 h-7 w-full" preserveAspectRatio="none">
                <polyline points="0,22 18,18 36,20 54,12 72,14 100,5" fill="none" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-white p-3">
                <Users size={15} className="text-leaf-600" />
                <p className="mt-1 text-lg font-extrabold leading-none">3</p>
                <p className="text-[10px] text-ink/50">অতিথি এখন</p>
              </div>
              <div className="rounded-2xl bg-white p-3">
                <Wifi size={15} className="text-leaf-600" />
                <p className="mt-1 text-lg font-extrabold leading-none">42 GB</p>
                <p className="text-[10px] text-ink/50">শেয়ার হয়েছে</p>
              </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between rounded-2xl bg-white p-3">
              <span className="flex items-center gap-1.5 text-xs font-bold"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Sharing ON</span>
              <span className="grid h-6 w-6 place-items-center rounded-full bg-leaf-600 text-white"><Bell size={12} /></span>
            </div>
          </div>
          <span className="absolute -right-3 top-10 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold shadow-soft">+₹42 আজ</span>
          <span className="absolute -left-3 bottom-14 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold shadow-soft">UPI পেআউট</span>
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
        <h2 className="text-lg font-extrabold tracking-tight">কীভাবে কাজ করে</h2>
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

      <section aria-label="প্যাক" className="space-y-3">
        <h2 className="text-lg font-extrabold tracking-tight">প্যাকসমূহ</h2>
        {packs.map((p) => (
          <Card key={p.name} className="!p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-bold">{p.name}{p.popular && <span className="ml-2 rounded-full bg-leaf-50 px-2 py-0.5 text-[11px] font-bold text-leaf-600">সবচেয়ে জনপ্রিয়</span>}</h3>
                <p className="mt-0.5 text-sm text-ink/55">{p.detail}</p>
              </div>
              <p className="text-2xl font-extrabold tracking-tight">{p.price}</p>
            </div>
          </Card>
        ))}
        <PillLink href="/packs">সব প্যাক দেখুন</PillLink>
      </section>

      <DarkCard>
        <span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-white/10 text-white"><Store size={20} /></span>
        <h2 className="mt-3 text-lg font-extrabold tracking-tight">দোকান বা বাড়ির বাড়তি ব্রডব্যান্ড থেকে আয় করুন</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-white/70">
          প্রতি অতিথি প্যাকের 30% আপনার, প্রতি মাসে UPI-তে পেআউট। শেয়ারিংয়ের সময় ও স্পিড লিমিট
          আপনার নিয়ন্ত্রণে, অতিথিরা আপনার হোম নেটওয়ার্ক থেকে সম্পূর্ণ আলাদা, আর ড্যাশবোর্ডে
          অতিথিদের পরিচয় গোপন (anonymised) থাকে।
        </p>
        <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
          <ShieldCheck size={15} aria-hidden /> PM-WANI নিয়ম মেনে, নিরাপদ ও বৈধ
        </p>
        <PillLink href="/host" light className="mt-4">হোস্ট ড্যাশবোর্ড খুলুন</PillLink>
      </DarkCard>
    </div>
  );
}
