"use client";
import { useCallback, useEffect, useState } from "react";
import HostAssistant from "@/components/HostAssistant";
import { Bell, LogOut, MapPin, UserRound, Users, Wallet } from "lucide-react";
import { BarChart, Card, DarkCard, DemoBadge, Eyebrow, PageHead, PillButton, ProgressRing } from "@/components/ui";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import Logo from "@/components/Logo";

type Summary = {
  demo?: boolean; hostName: string; routerOnline: boolean; routerId?: string;
  guestsNow: number; guestIds: string[]; earningsTodayInr: number; earningsMonthInr: number;
  payouts: { id: string; period: string; amountInr: number; status: string; upiRef?: string }[];
  settings: { sharingOn: boolean; speedLimitMbps: number; openTime: string; closeTime: string };
};
const DEMO_SUMMARY: Summary = {
  demo: true, hostName: "Demo Host", routerOnline: true, guestsNow: 3,
  guestIds: ["guest-8f3a", "guest-21bc", "guest-9d04"], earningsTodayInr: 42, earningsMonthInr: 1180,
  payouts: [
    { id: "p1", period: "Nov 2026", amountInr: 1045, status: "paid", upiRef: "UPI/DEMO123" },
    { id: "p2", period: "Oct 2026", amountInr: 890, status: "paid", upiRef: "UPI/DEMO098" },
  ],
  settings: { sharingOn: true, speedLimitMbps: 10, openTime: "07:00", closeTime: "23:00" },
};

export default function HostPage() {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(false);
  const configured = isSupabaseConfigured();

  const loadSummary = useCallback(async () => {
    try {
      const supabase = getSupabase();
      const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
      const res = await fetch("/api/host/summary", { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!res.ok) throw new Error("summary failed");
      setSummary(await res.json());
    } catch { setSummary(DEMO_SUMMARY); }
  }, []);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) { setSummary(DEMO_SUMMARY); return; }
    supabase.auth.getSession().then(({ data }) => { setUserEmail(data.session?.user.email ?? null); loadSummary(); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => { setUserEmail(session?.user.email ?? null); loadSummary(); });
    // Live router status via Supabase Realtime on `routers` table (graceful fallback: polling summary).
    const channel = supabase.channel("routers-status")
      .on("postgres_changes", { event: "*", schema: "public", table: "routers" }, (payload) => {
        const row = payload.new as { online?: boolean; is_online?: boolean };
        setSummary((s) => (s ? { ...s, routerOnline: Boolean(row.online ?? row.is_online ?? s.routerOnline) } : s));
      }).subscribe();
    const poll = setInterval(loadSummary, 60_000);
    return () => { sub.subscription.unsubscribe(); supabase.removeChannel(channel); clearInterval(poll); };
  }, [loadSummary]);

  async function signIn(e: React.FormEvent) {
    e.preventDefault(); setError(""); setBusy(true);
    const supabase = getSupabase();
    if (!supabase) { setError("Supabase is not configured — showing demo data."); setBusy(false); return; }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
    setBusy(false);
  }
  async function saveSettings(next: Summary["settings"]) {
    setSummary((s) => (s ? { ...s, settings: next } : s)); setNotice("");
    try {
      const supabase = getSupabase();
      const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
      const res = await fetch("/api/host/settings", { method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(next) });
      const data = await res.json().catch(() => ({}));
      setNotice(res.ok ? (data.demo ? "Saved locally (demo mode)." : "Settings saved") : (data.error || "Could not save settings."));
    } catch { setNotice("Could not save settings — check connection."); }
  }

  const s = summary;
  const trend = s?.demo
    ? { values: [18, 26, 22, 34, 28, 42, 38], labels: ["6 days ago", "3 days ago", "Today"], note: "Daily earnings, last 7 days (demo)" }
    : { values: [Math.max(s?.earningsTodayInr ?? 0, 1), Math.max(s?.earningsMonthInr ?? 0, 1)], labels: ["Today", "This month"], note: "Your 30% share" };
  const inputCls = "mt-1.5 w-full rounded-2xl bg-appbg px-4 py-3 outline-none ring-accent/40 focus:ring-2";
  return (
    <div className="space-y-5">
      <PageHead eyebrow="Owner mode · মালিক মোড" title="হোস্ট ড্যাশবোর্ড" right={s?.demo ? <DemoBadge /> : undefined} />
      {s?.demo && <p className="-mt-2 text-sm text-ink/55">এটি ডেমো ড্যাশবোর্ড — সব সংখ্যা নমুনা। আসল ড্যাশবোর্ডের জন্য মালিক লগইন করুন।</p>}
      {userEmail && (
        <p className="flex items-center justify-between rounded-full bg-white py-2 pl-4 pr-2 text-sm font-medium shadow-soft">
          <span className="truncate">{userEmail}</span>
          <button onClick={() => getSupabase()?.auth.signOut()} className="flex shrink-0 items-center gap-1.5 rounded-full bg-coal px-3.5 py-2 text-xs font-semibold text-white">
            <LogOut size={13} aria-hidden /> Sign out
          </button>
        </p>
      )}

      {!userEmail && (
        <Card>
          <form onSubmit={signIn}>
            <div className="flex items-center gap-3"><Logo size={44} /><div>
            <h2 className="text-lg font-extrabold tracking-tight">মালিক লগইন</h2>
            <p className="text-sm text-ink/55">আপনার দোকানের Wi-Fi, আয় ও অতিথি — এক জায়গায়।</p></div></div>
            <p className="mt-3 text-sm text-ink/55">{configured ? "আপনার হোস্ট অ্যাকাউন্ট দিয়ে লগইন করুন।" : "Supabase env vars are not set yet — demo data is shown below."}</p>
            {error && <p role="alert" className="mt-3 rounded-2xl bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p>}
            <label htmlFor="email" className="mt-5 block text-sm font-semibold">Email</label>
            <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
            <label htmlFor="password" className="mt-4 block text-sm font-semibold">Password</label>
            <input id="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
            <PillButton disabled={busy} className="mt-5">{busy ? "Signing in…" : "Sign in"}</PillButton>
          </form>
        </Card>
      )}

      {!s ? <p className="text-ink/50">Loading dashboard…</p> : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <DarkCard className="!p-4">
              <Eyebrow dark>এই মাসের আয়</Eyebrow>
              <p className="mt-2 text-[28px] font-extrabold leading-none tracking-tight">₹{s.earningsMonthInr.toLocaleString("en-IN")}</p>
              <svg viewBox="0 0 100 26" className="mt-2 h-6 w-full" preserveAspectRatio="none" aria-hidden>
                <polyline points="0,20 18,15 36,18 54,10 72,13 100,4" fill="none" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
              <p className="mt-1 text-xs text-white/55">আজ ₹{s.earningsTodayInr.toLocaleString("en-IN")} · আপনার 30% ভাগ</p>
              <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold">
                <span aria-hidden className={`h-2 w-2 rounded-full ${s.routerOnline ? "bg-emerald-400" : "bg-red-400"}`} />
                Router {s.routerOnline ? "online" : "offline"}
              </p>
            </DarkCard>
            <DarkCard className="!p-4">
              <Eyebrow dark>অতিথি এখন</Eyebrow>
              <div className="mt-2 flex items-center gap-3">
                <p className="text-[28px] font-bold leading-none tracking-tight">{s.guestsNow}</p>
                <Users size={20} aria-hidden className="text-white/50" />
              </div>
              <p className="mt-2 break-words text-xs leading-relaxed text-white/55">{s.guestIds.join(", ") || "No guests yet"} (anonymised)</p>
            </DarkCard>
          </div>

          <Card>
            <div className="flex items-start justify-between gap-3">
              <div><h2 className="font-bold">Earnings trend</h2><p className="mt-0.5 text-xs text-ink/50">{trend.note}</p></div>
              {s.demo && <DemoBadge />}
            </div>
            <div className="mt-4"><BarChart values={trend.values} labels={trend.labels} /></div>
          </Card>

          <div className="grid grid-cols-2 gap-3">
            <Card className="!p-4">
              <h2 className="text-sm font-bold">Guest limit usage</h2>
              <div className="mt-3 flex justify-center">
                <ProgressRing dark={false} pct={Math.min(100, s.guestsNow * 10)} label={String(s.guestsNow)} sub="guests now" />
              </div>
              <p className="mt-2 text-center text-xs text-ink/50">Speed limit {s.settings.speedLimitMbps} Mbps per guest</p>
            </Card>
            <Card className="!p-4">
              <h2 className="flex items-center gap-1.5 text-sm font-bold"><Bell size={15} aria-hidden /> Alerts</h2>
              <p className="mt-2.5 text-sm leading-relaxed text-ink/60">
                {s.routerOnline ? "All good — your router is online and sharing." : "Router offline. Check power and broadband, then restart it."}
              </p>
              {s.demo && <p className="mt-2 text-xs text-ink/45">Demo alert. Real alerts appear here once your router is set up.</p>}
            </Card>
          </div>

          <Card>
            <h2 className="flex items-center gap-2 font-bold"><MapPin size={18} aria-hidden /> My location</h2>
            <p className="mt-1 text-sm text-ink/55">{s.hostName}{s.demo ? " · Demo location" : ""} · {s.routerOnline ? "Online" : "Offline"} (live via Supabase Realtime)</p>
            {notice && <p aria-live="polite" className="mt-3 rounded-2xl bg-leaf-50 p-3 text-sm font-medium text-leaf-700">{notice}</p>}
            <div className="mt-4 flex items-center justify-between">
              <span id="sharing-label" className="font-semibold">Sharing {s.settings.sharingOn ? "ON" : "OFF"}</span>
              <button type="button" role="switch" aria-checked={s.settings.sharingOn} aria-labelledby="sharing-label"
                onClick={() => saveSettings({ ...s.settings, sharingOn: !s.settings.sharingOn })}
                className={`relative h-8 w-14 rounded-full transition ${s.settings.sharingOn ? "bg-coal" : "bg-ink/25"}`}>
                <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${s.settings.sharingOn ? "left-7" : "left-1"}`} />
              </button>
            </div>
            <label htmlFor="speed" className="mt-5 block text-sm font-semibold">Guest speed limit: {s.settings.speedLimitMbps} Mbps</label>
            <input id="speed" type="range" min={1} max={50} step={1} value={s.settings.speedLimitMbps}
              onChange={(e) => setSummary({ ...s, settings: { ...s.settings, speedLimitMbps: Number(e.target.value) } })}
              onMouseUp={() => saveSettings(s.settings)} onTouchEnd={() => saveSettings(s.settings)} className="mt-2 w-full" />
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div><label htmlFor="open" className="text-sm font-semibold">Opens at</label>
                <input id="open" type="time" value={s.settings.openTime} onChange={(e) => saveSettings({ ...s.settings, openTime: e.target.value })} className={inputCls} /></div>
              <div><label htmlFor="close" className="text-sm font-semibold">Closes at</label>
                <input id="close" type="time" value={s.settings.closeTime} onChange={(e) => saveSettings({ ...s.settings, closeTime: e.target.value })} className={inputCls} /></div>
            </div>
            <p className="mt-3 text-xs text-ink/50">Changes apply to your router within a minute via the edge API.</p>
          </Card>

          <Card>
            <h2 className="flex items-center gap-2 font-bold"><Wallet size={18} aria-hidden /> UPI payout history</h2>
            <ul className="mt-1 divide-y divide-appbg">
              {s.payouts.length === 0 && <li className="py-3 text-sm text-ink/55">No payouts yet. First payout lands after your first month.</li>}
              {s.payouts.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-3 text-sm">
                  <span><span className="font-semibold">{p.period}</span>{p.upiRef && <span className="block text-xs text-ink/50">{p.upiRef}</span>}</span>
                  <span className="text-right"><span className="font-bold">₹{p.amountInr.toLocaleString("en-IN")}</span>
                  <span className={`block text-xs font-semibold ${p.status === "paid" ? "text-leaf-600" : "text-marigold-500"}`}>{p.status}</span></span>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <div className="-mx-5 -mt-5 mb-4 flex items-center gap-3 rounded-t-3xl bg-coal px-5 py-4 text-white">
              <span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-white/10"><UserRound size={20} /></span>
              <div><h2 className="font-extrabold tracking-tight">{s.hostName}</h2>
              <p className="text-xs font-semibold text-emerald-300">KYC: {s.demo ? "Demo" : "Verified"} · UPI পেআউট</p></div>
            </div>
            <h2 className="sr-only">Profile</h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex justify-between"><dt className="text-ink/55">Name</dt><dd className="font-semibold">{s.hostName}</dd></div>
              <div className="flex justify-between"><dt className="text-ink/55">Revenue share</dt><dd className="font-semibold">30%</dd></div>
              <div className="flex justify-between"><dt className="text-ink/55">Payout</dt><dd className="font-semibold">Monthly to UPI</dd></div>
              <div className="flex justify-between"><dt className="text-ink/55">Sharing hours</dt><dd className="font-semibold">{s.settings.openTime} – {s.settings.closeTime}</dd></div>
            </dl>
          </Card>

          <HostAssistant context={`Host: ${s.hostName}. Router ${s.routerOnline ? "online" : "offline"}. Guests now: ${s.guestsNow}. Earnings today ₹${s.earningsTodayInr}, this month ₹${s.earningsMonthInr} (30% share). Sharing ${s.settings.sharingOn ? "on" : "off"}, speed limit ${s.settings.speedLimitMbps} Mbps, hours ${s.settings.openTime}-${s.settings.closeTime}.`} />
        </>
      )}
    </div>
  );
}
