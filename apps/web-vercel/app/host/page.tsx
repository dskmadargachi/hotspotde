"use client";
import { useCallback, useEffect, useState } from "react";
import HostAssistant from "@/components/HostAssistant";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";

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
      setNotice(res.ok ? (data.demo ? "Saved locally (demo mode)." : "Settings saved ✓") : (data.error || "Could not save settings."));
    } catch { setNotice("Could not save settings — check connection."); }
  }

  const s = summary;
  return (
    <div className="space-y-5 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Host Dashboard</h1>
        {s?.demo && <span className="rounded-full bg-marigold-400/30 px-3 py-1 text-xs font-bold text-marigold-500">DEMO DATA — sign in / configure Supabase for live data</span>}
        {userEmail && <span className="text-sm text-ink/60">{userEmail} · <button className="underline" onClick={() => getSupabase()?.auth.signOut()}>Sign out</button></span>}
      </div>

      {!userEmail && (
        <form onSubmit={signIn} className="max-w-md rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5">
          <h2 className="font-semibold">Host sign in</h2>
          <p className="mt-1 text-sm text-ink/60">{configured ? "Use your Supabase host account." : "Supabase env vars are not set yet — demo data is shown below."}</p>
          {error && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
          <label htmlFor="email" className="mt-3 block text-sm font-medium">Email</label>
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-leaf-100 px-3 py-2.5" />
          <label htmlFor="password" className="mt-3 block text-sm font-medium">Password</label>
          <input id="password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-xl border border-leaf-100 px-3 py-2.5" />
          <button disabled={busy} className="mt-4 w-full rounded-xl bg-leaf-600 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Signing in…" : "Sign in"}</button>
        </form>
      )}

      {!s ? <p className="text-ink/50">Loading dashboard…</p> : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Overview">
            <article className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5">
              <h2 className="text-sm font-medium text-ink/55">Router status</h2>
              <p className="mt-2 text-xl font-bold"><span aria-hidden className={`mr-2 inline-block h-3 w-3 rounded-full ${s.routerOnline ? "bg-leaf-500" : "bg-red-500"}`} />{s.routerOnline ? "Online" : "Offline"}</p>
              <p className="text-xs text-ink/50">Live via Supabase Realtime</p>
            </article>
            <article className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5">
              <h2 className="text-sm font-medium text-ink/55">Guests connected now</h2>
              <p className="mt-2 text-3xl font-bold">{s.guestsNow}</p>
              <p className="text-xs text-ink/50">{s.guestIds.join(", ") || "—"} (anonymised)</p>
            </article>
            <article className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5">
              <h2 className="text-sm font-medium text-ink/55">Earnings today (your 30%)</h2>
              <p className="mt-2 text-3xl font-bold text-leaf-700">₹{s.earningsTodayInr.toLocaleString("en-IN")}</p>
            </article>
            <article className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5">
              <h2 className="text-sm font-medium text-ink/55">Earnings this month (30%)</h2>
              <p className="mt-2 text-3xl font-bold text-leaf-700">₹{s.earningsMonthInr.toLocaleString("en-IN")}</p>
            </article>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5" aria-label="Sharing controls">
              <h2 className="font-semibold">Sharing controls</h2>
              {notice && <p aria-live="polite" className="mt-2 rounded-lg bg-leaf-50 p-2 text-sm text-leaf-700">{notice}</p>}
              <div className="mt-4 flex items-center justify-between">
                <span id="sharing-label" className="font-medium">Sharing {s.settings.sharingOn ? "On" : "Off"}</span>
                <button type="button" role="switch" aria-checked={s.settings.sharingOn} aria-labelledby="sharing-label"
                  onClick={() => saveSettings({ ...s.settings, sharingOn: !s.settings.sharingOn })}
                  className={`relative h-8 w-14 rounded-full transition ${s.settings.sharingOn ? "bg-leaf-600" : "bg-ink/25"}`}>
                  <span className={`absolute top-1 h-6 w-6 rounded-full bg-white transition-all ${s.settings.sharingOn ? "left-7" : "left-1"}`} />
                </button>
              </div>
              <label htmlFor="speed" className="mt-5 block font-medium">Guest speed limit: {s.settings.speedLimitMbps} Mbps</label>
              <input id="speed" type="range" min={1} max={50} step={1} value={s.settings.speedLimitMbps}
                onChange={(e) => setSummary({ ...s, settings: { ...s.settings, speedLimitMbps: Number(e.target.value) } })}
                onMouseUp={() => saveSettings(s.settings)} onTouchEnd={() => saveSettings(s.settings)} className="mt-2 w-full accent-[#17613a]" />
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div><label htmlFor="open" className="text-sm font-medium">Opens at</label>
                  <input id="open" type="time" value={s.settings.openTime} onChange={(e) => saveSettings({ ...s.settings, openTime: e.target.value })} className="mt-1 w-full rounded-xl border border-leaf-100 px-3 py-2.5" /></div>
                <div><label htmlFor="close" className="text-sm font-medium">Closes at</label>
                  <input id="close" type="time" value={s.settings.closeTime} onChange={(e) => saveSettings({ ...s.settings, closeTime: e.target.value })} className="mt-1 w-full rounded-xl border border-leaf-100 px-3 py-2.5" /></div>
              </div>
              <p className="mt-3 text-xs text-ink/50">Changes apply to your router within a minute via the edge API.</p>
            </section>

            <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5" aria-label="Payout history">
              <h2 className="font-semibold">UPI payout history</h2>
              <ul className="mt-3 divide-y divide-leaf-50">
                {s.payouts.length === 0 && <li className="py-3 text-sm text-ink/55">No payouts yet. First payout lands after your first month.</li>}
                {s.payouts.map((p) => (
                  <li key={p.id} className="flex items-center justify-between py-3 text-sm">
                    <span><span className="font-medium">{p.period}</span>{p.upiRef && <span className="block text-xs text-ink/50">{p.upiRef}</span>}</span>
                    <span className="text-right"><span className="font-bold">₹{p.amountInr.toLocaleString("en-IN")}</span>
                    <span className={`block text-xs font-medium ${p.status === "paid" ? "text-leaf-600" : "text-marigold-500"}`}>{p.status}</span></span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <HostAssistant context={`Host: ${s.hostName}. Router ${s.routerOnline ? "online" : "offline"}. Guests now: ${s.guestsNow}. Earnings today ₹${s.earningsTodayInr}, this month ₹${s.earningsMonthInr} (30% share). Sharing ${s.settings.sharingOn ? "on" : "off"}, speed limit ${s.settings.speedLimitMbps} Mbps, hours ${s.settings.openTime}-${s.settings.closeTime}.`} />
        </>
      )}
    </div>
  );
}
