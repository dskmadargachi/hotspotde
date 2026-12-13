"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Download, Eye, EyeOff, LogOut, MapPin, Printer, QrCode, Store, UserRound, Users, Wallet } from "lucide-react";
import { Banner, BarChart, Card, DarkCard, DemoBadge, Eyebrow, PageHead, PillButton, ProgressRing } from "@/components/ui";
import { CountUp, Reveal, Skeleton } from "@/components/motion";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import { useLang } from "@/components/LanguageProvider";
import { useRole } from "@/components/RoleProvider";
import { fmt } from "@/lib/i18n";

type Summary = {
  demo?: boolean; hostName: string; routerOnline: boolean; routerId?: string;
  guestsNow: number; guestIds: string[]; earningsTodayInr: number; earningsMonthInr: number;
  payouts: { id: string; period: string; amountInr: number; status: string; upiRef?: string }[];
  revenueSharePct?: number; upiId?: string; accountStatus?: string;
  sessionsMonth?: number; dataSharedBytes?: number; payoutPendingInr?: number;
  routerName?: string | null; routerSsid?: string | null; routerLocation?: string | null;
  routerLastSeenAt?: string | null;
  settings: { sharingOn: boolean; speedLimitMbps: number; openTime: string; closeTime: string; maxGuests?: number };
};
const DEMO_SUMMARY: Summary = {
  demo: true, hostName: "Demo Host", routerOnline: true, guestsNow: 3,
  guestIds: ["guest-8f3a", "guest-21bc", "guest-9d04"], earningsTodayInr: 42, earningsMonthInr: 1180,
  payouts: [
    { id: "p1", period: "Nov 2026", amountInr: 1045, status: "paid", upiRef: "UPI/DEMO123" },
    { id: "p2", period: "Oct 2026", amountInr: 890, status: "paid", upiRef: "UPI/DEMO098" },
  ],
  revenueSharePct: 50,
  settings: { sharingOn: true, speedLimitMbps: 30, openTime: "07:00", closeTime: "23:00", maxGuests: 20 },
  upiId: "demo@okhdfcbank", sessionsMonth: 86, dataSharedBytes: 42 * 1024 ** 3, payoutPendingInr: 0,
  routerName: "Demo router", routerSsid: "HotspotDe", routerLocation: null, routerLastSeenAt: null,
};

export default function HostPage() {
  const { t } = useLang();
  const { hostSession, setHostSession } = useRole();
  const [identifier, setIdentifier] = useState(""); const [password, setPassword] = useState("");
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [upiDraft, setUpiDraft] = useState<string | null>(null);
  const [error, setError] = useState(""); const [errorCode, setErrorCode] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(false); const [showPassword, setShowPassword] = useState(false);
  const configured = isSupabaseConfigured();
  // Whether the initial auth check has finished, and whether it found a
  // session. Demo figures may only be shown once we know the visitor is
  // logged out — never while auth is still resolving or after login.
  const authRef = useRef<{ resolved: boolean; signedIn: boolean }>({ resolved: false, signedIn: false });

  const loadSummary = useCallback(async () => {
    const supabase = getSupabase();
    const session = supabase ? (await supabase.auth.getSession()).data.session : null;
    if (!session && hostSession) {
      try {
        const res = await fetch("/api/host/summary", { headers: { "x-host-token": hostSession.token } });
        if (!res.ok) {
          const body = await res.json().catch(() => ({})) as { code?: string };
          setErrorCode(body.code || `http_${res.status}`);
          setSummary(null); setError(t.dashboardLoadError);
          return;
        }
        setSummary(await res.json()); setError(""); setErrorCode("");
      } catch { setSummary(null); setError(t.dashboardLoadError); }
      return;
    }
    if (!supabase) { setSummary(DEMO_SUMMARY); return; }
    if (!session) {
      // Logged out (once auth has resolved): show the demo dashboard.
      // Before auth resolves, do nothing — a session may still appear, and
      // an unauthenticated fetch would 401 and wrongly trigger demo data.
      if (authRef.current.resolved && !authRef.current.signedIn) setSummary(DEMO_SUMMARY);
      return;
    }
    try {
      const res = await fetch("/api/host/summary", { headers: { Authorization: `Bearer ${session.access_token}` } });
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { code?: string };
        setErrorCode(body.code || `http_${res.status}`);
        throw new Error("summary failed");
      }
      setSummary(await res.json());
      setError(""); setErrorCode("");
    } catch {
      // A logged-in host whose summary fails must not keep seeing demo
      // figures as if they were real: clear them and show the error.
      const current = (await supabase.auth.getSession()).data.session;
      if (current) { setSummary(null); setError(t.dashboardLoadError); }
      else if (authRef.current.resolved && !authRef.current.signedIn) setSummary(DEMO_SUMMARY);
    }
  }, [t.dashboardLoadError, hostSession]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("forgot") === "1")
      setNotice(t.resetSentGeneric);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (hostSession) { authRef.current = { resolved: true, signedIn: true }; loadSummary(); }
    const supabase = getSupabase();
    if (!supabase) { if (!hostSession) setSummary(DEMO_SUMMARY); return; }
    supabase.auth.getSession().then(({ data }) => {
      authRef.current = { resolved: true, signedIn: Boolean(data.session) };
      setUserEmail(data.session?.user.email ?? null);
      loadSummary();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      authRef.current = { resolved: true, signedIn: Boolean(session) };
      setUserEmail(session?.user.email ?? null);
      // On login, drop any demo figures immediately instead of leaving
      // them on screen until (or unless) the real summary arrives.
      if (session) { setSummary((prev) => (prev?.demo ? null : prev)); setError(""); }
      loadSummary();
    });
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
    e.preventDefault(); setError(""); setNotice(""); setNeedsConfirm(false);
    const id = identifier.trim();
    const digits = id.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
    if (!/^[6-9]\d{9}$/.test(digits) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(id)) {
      setError(t.invalidIdentifier); return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/host/password-login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: id, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.code === "email_not_confirmed") { setNeedsConfirm(true); setError(t.emailNotConfirmed); }
        else if (data.code === "account_not_found") setError(t.accountNotFound);
        else if (data.code === "rate_limited") setError(t.tooManyTries);
        else if (data.code === "invalid_identifier") setError(t.invalidIdentifier);
        else setError(t.invalidCredentials);
        return;
      }
      if (data.hostToken) {
        setHostSession({
          token: data.hostToken, phone: data.phone || "",
          name: data.hostName || "", expiresAt: Date.now() + 30 * 24 * 3600 * 1000,
        });
        loadSummary();
      } else if (data.needsProfile && data.supabase) {
        const supabase = getSupabase();
        if (supabase) {
          await supabase.auth.setSession({
            access_token: data.supabase.accessToken, refresh_token: data.supabase.refreshToken,
          });
          await fetch("/api/host/ensure-profile", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.supabase.accessToken}` },
            body: "{}",
          }).catch(() => null);
        }
        loadSummary();
      }
    } catch { setError(t.loginFailed); }
    finally { setBusy(false); }
  }
  async function forgotPassword() {
    setError(""); setNotice("");
    if (!identifier.trim()) { setError(t.invalidIdentifier); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/host/forgot-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.code === "no_email_on_account") setError(t.noEmailOnAccount);
      else if (!res.ok) setError(t.resetLinkFailed);
      else setNotice(t.resetSentGeneric);
    } catch { setError(t.resetLinkFailed); }
    finally { setBusy(false); }
  }
  async function resendConfirmation() {
    const supabase = getSupabase();
    if (!supabase || !identifier.includes("@")) return;
    setBusy(true);
    const { error } = await supabase.auth.resend({
      type: "signup", email: identifier.trim().toLowerCase(),
      options: { emailRedirectTo: `${window.location.origin}/host` },
    });
    setBusy(false);
    if (error) setError(t.genericAuthError);
    else { setError(""); setNotice(t.resendConfirmationSent); }
  }
  async function saveSettings(next: Summary["settings"] & { upiId?: string }) {
    setSummary((s) => (s ? { ...s, settings: next } : s)); setNotice("");
    try {
      const supabase = getSupabase();
      const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
      const res = await fetch("/api/host/settings", { method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(hostSession ? { "x-host-token": hostSession.token } : {}) },
        body: JSON.stringify(next) });
      const data = await res.json().catch(() => ({}));
      setNotice(res.ok ? (data.demo ? t.savedDemo : t.settingsSaved) : (data.error || t.couldNotSave));
    } catch { setNotice(t.couldNotSaveConn); }
  }

  async function requestPayout() {
    setNotice("");
    try {
      const supabase = getSupabase();
      const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
      const res = await fetch("/api/host/payout-request", { method: "POST",
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(hostSession ? { "x-host-token": hostSession.token } : {}) } });
      const data = await res.json().catch(() => ({}));
      if (res.ok) { setNotice(t.payoutRequested); loadSummary(); }
      else setNotice(data.error || t.couldNotSave);
    } catch { setNotice(t.couldNotSaveConn); }
  }
  const s = summary;
  const trend = s?.demo
    ? { values: [18, 26, 22, 34, 28, 42, 38], labels: [t.trend6DaysAgo, t.trend3DaysAgo, t.today], note: t.trendDemoNote }
    : { values: [Math.max(s?.earningsTodayInr ?? 0, 1), Math.max(s?.earningsMonthInr ?? 0, 1)], labels: [t.today, t.thisMonth], note: t.trendRealNote };
  const hostName = s?.demo ? t.demoHost : s?.hostName;
  const signedIn = Boolean(userEmail || hostSession);
  const identityLabel = userEmail || (hostSession ? `+91 ${hostSession.phone}` : "");
  const inputCls = "mt-1.5 w-full rounded-2xl bg-appbg px-4 py-3 outline-none ring-accent/40 focus:ring-2";
  return (
    <div className="space-y-4 pb-4 sm:space-y-5">
      <PageHead eyebrow={t.ownerMode} title={t.hostDashboard} subtitle={t.heroHostSub} icon={Store} right={s?.demo ? <DemoBadge label={t.demoWord} /> : undefined} />
      {(signedIn || !configured) && s?.demo && <p className="-mt-2 text-sm text-ink/55">{t.demoDashboardNote}</p>}
      {signedIn && (
        <p className="flex items-center justify-between rounded-full bg-white py-2 pl-4 pr-2 text-sm font-medium shadow-soft">
          <span className="truncate">{identityLabel}</span>
          <button onClick={() => { setHostSession(null); getSupabase()?.auth.signOut(); }} className="hd-tap flex shrink-0 items-center gap-1.5 rounded-full bg-coal px-3.5 py-2 text-xs font-semibold text-white hover:bg-black">
            <LogOut size={13} aria-hidden /> {t.signOut}
          </button>
        </p>
      )}

      {s?.accountStatus === "suspended" && <Banner>{t.accountSuspended}</Banner>}
      {signedIn && error && <Banner key={error}>{error}{errorCode && <span className="mt-1 block font-mono text-xs opacity-70">({errorCode})</span>}</Banner>}

      {!signedIn && (
        <Card className="mx-auto w-full max-w-md !p-4 sm:!p-5">
          <div className="text-center">
            <span aria-hidden className="mx-auto grid h-12 w-12 place-items-center rounded-3xl bg-coal text-white">
              <Store size={22} />
            </span>
            <h2 className="mt-3 text-lg font-extrabold tracking-tight">{t.ownerLoginTitle}</h2>
            <p className="text-sm text-ink/55">{t.ownerLoginSub}</p>
          </div>
          <form onSubmit={signIn} className="mt-2" noValidate>
            {error && <Banner key={error} className="mt-3 !rounded-2xl !p-3">{error}</Banner>}
            {needsConfirm && identifier.includes("@") && (
              <button type="button" disabled={busy} onClick={resendConfirmation}
                className="hd-tap mt-2.5 w-full rounded-full bg-ink/5 py-2.5 text-sm font-bold text-ink/75 disabled:opacity-40">
                {t.resendConfirmation}
              </button>
            )}
            <label htmlFor="identifier" className="mt-4 block text-sm font-semibold">{t.emailOrMobile}</label>
            <input id="identifier" type="text" autoComplete="username" value={identifier}
              onChange={(e) => setIdentifier(e.target.value)} className={inputCls} />
            <p className="mt-1.5 text-xs text-ink/50">{t.loginIdentifierHint}</p>
            <label htmlFor="password" className="mt-4 block text-sm font-semibold">{t.password}</label>
            <div className="relative">
              <input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password"
                value={password} onChange={(e) => setPassword(e.target.value)} className={`${inputCls} pr-12`} />
              <button type="button" aria-label={showPassword ? t.hidePassword : t.showPassword}
                onClick={() => setShowPassword((v) => !v)}
                className="hd-tap absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-ink/50 hover:bg-black/5">
                {showPassword ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
              </button>
            </div>
            <PillButton loading={busy} className="mt-5">{busy ? t.signingIn : t.signIn}</PillButton>
            {notice && <Banner tone="success" className="mt-3 !rounded-2xl !p-3">{notice}</Banner>}
          </form>
          <p className="mt-4 text-center">
            <button type="button" disabled={busy} onClick={forgotPassword}
              className="text-sm font-bold text-ink underline disabled:opacity-40">
              {t.forgotPasswordShort}
            </button>
          </p>
          <div className="mt-4 border-t border-appbg pt-4">
            <Link href="/host/signup"
              className="hd-tap flex w-full items-center justify-center rounded-full bg-ink/5 py-3 text-sm font-bold text-ink">
              {t.createHostAccount}
            </Link>
          </div>
        </Card>
      )}

      {!signedIn && configured ? null : !s ? (<div className="space-y-3" aria-busy="true" aria-label={t.loadingDashboard}><div className="grid grid-cols-2 gap-3"><Skeleton className="h-36" /><Skeleton className="h-36" /></div><Skeleton className="h-52" /><Skeleton className="h-40" /></div>) : (
        <>
          <Reveal><div className="grid grid-cols-2 gap-3">
            <DarkCard className="!p-4">
              <Eyebrow dark>{t.earningsThisMonth}</Eyebrow>
              <p className="mt-2 text-[28px] font-extrabold leading-none tracking-tight"><CountUp value={s.earningsMonthInr} prefix="₹" /></p>
              <svg viewBox="0 0 100 26" className="mt-2 h-6 w-full" preserveAspectRatio="none" aria-hidden>
                <polyline points="0,20 18,15 36,18 54,10 72,13 100,4" fill="none" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" className="hd-draw" style={{ ["--hd-dash" as string]: 150 }} />
              </svg>
              <p className="mt-1 text-xs text-white/55">{fmt(t.todayShare, { amount: s.earningsTodayInr.toLocaleString("en-IN") })}</p>
              <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold">
                <span aria-hidden className="relative flex h-2 w-2">
                  {s.routerOnline && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />}
                  <span className={`relative inline-flex h-2 w-2 rounded-full ${s.routerOnline ? "bg-emerald-400" : "bg-red-400"}`} />
                </span>
                {t.routerWord} {s.routerOnline ? t.online : t.offline}
              </p>
            </DarkCard>
            <Card className="!p-4">
              <Eyebrow>{t.guestsNow}</Eyebrow>
              <div className="mt-2 flex items-center gap-3">
                <p className="text-[28px] font-bold leading-none tracking-tight"><CountUp value={s.guestsNow} /></p>
                <Users size={20} aria-hidden className="text-ink/40" />
              </div>
              <p className="mt-2 break-words text-xs leading-relaxed text-ink/55">{s.guestsNow > 0 ? t.anonymised : t.noGuestsYet}</p>
            </Card>
          </div></Reveal>

          <Card id="earnings">
            <div className="flex items-start justify-between gap-3">
              <div><h2 className="font-bold">{t.earningsTrend}</h2><p className="mt-0.5 text-xs text-ink/50">{trend.note}</p></div>
              {s.demo && <DemoBadge label={t.demoWord} />}
            </div>
            <div className="mt-4"><BarChart values={trend.values} labels={trend.labels} /></div>
          </Card>

          <div className="grid grid-cols-2 gap-3">
            <Card className="!p-4">
              <h2 className="text-sm font-bold">{t.guestLimitUsage}</h2>
              <div className="mt-3 flex justify-center">
                <ProgressRing dark={false} pct={Math.min(100, s.guestsNow * 10)} label={String(s.guestsNow)} sub={t.guestsNowSub} />
              </div>
              <p className="mt-2 text-center text-xs text-ink/50">{fmt(t.speedLimitPerGuest, { mbps: s.settings.speedLimitMbps })}</p>
            </Card>
            <Card id="alerts" className="!p-4">
              <h2 className="group flex items-center gap-1.5 text-sm font-bold"><Bell size={15} aria-hidden className="hd-icon-wiggle" /> {t.alerts}</h2>
              <p className="mt-2.5 text-sm leading-relaxed text-ink/60">
                {s.routerOnline ? t.alertAllGood : t.alertRouterOffline}
              </p>
              {s.demo && <p className="mt-2 text-xs text-ink/45">{t.alertDemo}</p>}
            </Card>
          </div>

          <Card>
            <h2 className="flex items-center gap-2 font-bold"><MapPin size={18} aria-hidden /> {t.myLocation}</h2>
            <p className="mt-1 text-sm text-ink/55">{hostName}{s.demo ? ` · ${t.demoLocation}` : ""} · {s.routerOnline ? t.online : t.offline}</p>
            {notice && <Banner tone="success" className="mt-3 !rounded-2xl !p-3">{notice}</Banner>}
            <div className="mt-4 flex items-center justify-between">
              <span id="sharing-label" className="font-semibold">{t.sharing} {s.settings.sharingOn ? "ON" : "OFF"}</span>
              <button type="button" role="switch" aria-checked={s.settings.sharingOn} aria-labelledby="sharing-label"
                onClick={() => saveSettings({ ...s.settings, sharingOn: !s.settings.sharingOn })}
                className={`relative h-8 w-14 rounded-full transition ${s.settings.sharingOn ? "bg-coal" : "bg-ink/25"}`}>
                <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${s.settings.sharingOn ? "left-7" : "left-1"}`} />
              </button>
            </div>
            <label htmlFor="speed" className="mt-5 block text-sm font-semibold">{fmt(t.guestSpeedLimit, { mbps: s.settings.speedLimitMbps })}</label>
            <input id="speed" type="range" min={1} max={30} step={1} value={s.settings.speedLimitMbps}
              onChange={(e) => setSummary({ ...s, settings: { ...s.settings, speedLimitMbps: Number(e.target.value) } })}
              onPointerUp={(e) => saveSettings({ ...s.settings, speedLimitMbps: Number((e.target as HTMLInputElement).value) })}
              onKeyUp={(e) => saveSettings({ ...s.settings, speedLimitMbps: Number((e.target as HTMLInputElement).value) })}
              className="mt-2 w-full" />
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div><label htmlFor="open" className="text-sm font-semibold">{t.opensAt}</label>
                <input id="open" type="time" value={s.settings.openTime} onChange={(e) => { if (e.target.value) saveSettings({ ...s.settings, openTime: e.target.value }); }} className={inputCls} /></div>
              <div><label htmlFor="close" className="text-sm font-semibold">{t.closesAt}</label>
                <input id="close" type="time" value={s.settings.closeTime} onChange={(e) => { if (e.target.value) saveSettings({ ...s.settings, closeTime: e.target.value }); }} className={inputCls} /></div>
            </div>
            <label htmlFor="maxguests" className="mt-4 block text-sm font-semibold">{t.maxGuests}: {s.settings.maxGuests ?? 20}</label>
            <input id="maxguests" type="range" min={1} max={50} step={1} value={s.settings.maxGuests ?? 20}
              onChange={(e) => setSummary({ ...s, settings: { ...s.settings, maxGuests: Number(e.target.value) } })}
              onPointerUp={(e) => saveSettings({ ...s.settings, maxGuests: Number((e.target as HTMLInputElement).value) })}
              onKeyUp={(e) => saveSettings({ ...s.settings, maxGuests: Number((e.target as HTMLInputElement).value) })}
              className="mt-2 w-full" />
            <label htmlFor="upi" className="mt-4 block text-sm font-semibold">{t.upiIdLabel}</label>
            <div className="mt-1.5 flex gap-2">
              <input id="upi" type="text" autoComplete="off" placeholder="yourname@okhdfcbank"
                value={upiDraft ?? s.upiId ?? ""} onChange={(e) => setUpiDraft(e.target.value)} className={`${inputCls} !mt-0 flex-1`} />
              <button type="button" className="shrink-0 rounded-full bg-coal px-4 text-sm font-semibold text-white"
                onClick={() => saveSettings({ ...s.settings, upiId: (upiDraft ?? s.upiId ?? "").trim() } as Summary["settings"])}>
                {t.saveUpi}
              </button>
            </div>
            <p className="mt-3 text-xs text-ink/50">{t.routerApplyNote}</p>
          </Card>

          <Card>
            <h2 className="flex items-center gap-2 font-bold"><Wallet size={18} aria-hidden /> {t.payoutHistory}</h2>
            {(s.payoutPendingInr ?? 0) > 0 && <p className="mt-1 text-sm font-semibold text-marigold-500">{fmt(t.payoutPendingNote, { amount: (s.payoutPendingInr ?? 0).toLocaleString("en-IN") })}</p>}
            <button type="button" onClick={requestPayout}
              className="hd-tap mt-3 w-full rounded-full bg-coal py-3 text-sm font-semibold text-white hover:bg-black">
              {t.requestPayout}
            </button>
            <ul className="mt-1 divide-y divide-appbg">
              {s.payouts.length === 0 && <li className="py-3 text-sm text-ink/55">{t.noPayouts}</li>}
              {s.payouts.map((p) => (
                <li key={p.id} className="flex items-center justify-between py-3 text-sm">
                  <span><span className="font-semibold">{p.period}</span>{p.upiRef && <span className="block text-xs text-ink/50">{p.upiRef}</span>}</span>
                  <span className="text-right"><span className="font-bold">₹{p.amountInr.toLocaleString("en-IN")}</span>
                  <span className={`block text-xs font-semibold ${p.status === "paid" ? "text-leaf-600" : "text-marigold-500"}`}>{p.status === "paid" ? t.statusPaid : p.status}</span></span>
                </li>
              ))}
            </ul>
          </Card>

          <div className="grid grid-cols-2 gap-3">
            <Card className="!p-4">
              <h2 className="text-sm font-bold">{t.routerStatus}</h2>
              {s.routerName || s.demo ? (<>
                <p className="mt-2 font-semibold">{s.routerName ?? t.routerWord}</p>
                <p className="text-xs text-ink/55">{s.routerSsid ?? ""}{s.routerLocation ? ` · ${s.routerLocation}` : ""}</p>
                <p className={`mt-1 text-sm font-semibold ${s.routerOnline ? "text-leaf-600" : "text-red-500"}`}>
                  {s.routerOnline ? t.online : t.offline} · {s.guestsNow} {t.guestsNowSub}</p>
                {s.routerLastSeenAt && <p className="text-xs text-ink/50">{t.lastSeen}: {new Date(s.routerLastSeenAt).toLocaleString()}</p>}
              </>) : <p className="mt-2 text-sm text-ink/55">{t.noRouterYet}</p>}
            </Card>
            <Card className="!p-4">
              <h2 className="text-sm font-bold">{t.dataShared}</h2>
              <p className="mt-2 text-xl font-bold">{((s.dataSharedBytes ?? 0) / 1024 ** 3).toFixed(1)} GB</p>
              <p className="mt-1 text-xs text-ink/55">{t.sessionsThisMonth}: {s.sessionsMonth ?? 0}</p>
            </Card>
          </div>

          <Card className="text-center">
            <h2 className="flex items-center justify-center gap-2 font-bold"><QrCode size={18} aria-hidden /> {t.shopQr}</h2>
            <p className="mt-1 text-sm text-ink/55">{t.shopQrNote}</p>
            {/* QR of the public portal login URL only — no personal data. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="Hotspot De QR code" width={220} height={220} className="mx-auto mt-4 rounded-2xl bg-white p-2 shadow-soft"
              src={`https://api.qrserver.com/v1/create-qr-code/?size=440x440&margin=8&data=${encodeURIComponent("https://hotspotde.vercel.app/login")}`} />
            <p className="mt-2 text-xs font-semibold text-ink/60">hotspotde.vercel.app/login</p>
            <div className="mt-4 flex justify-center gap-2">
              <a className="hd-tap flex items-center gap-1.5 rounded-full bg-coal px-4 py-2.5 text-sm font-semibold text-white"
                href={`https://api.qrserver.com/v1/create-qr-code/?size=880x880&margin=16&data=${encodeURIComponent("https://hotspotde.vercel.app/login")}`}
                download="hotspotde-qr.png" target="_blank" rel="noreferrer">
                <Download size={15} aria-hidden /> {t.downloadQr}
              </a>
              <button type="button" onClick={() => window.print()}
                className="hd-tap flex items-center gap-1.5 rounded-full bg-ink/5 px-4 py-2.5 text-sm font-semibold">
                <Printer size={15} aria-hidden /> {t.printPoster}
              </button>
            </div>
          </Card>

          <Card>
            <div className="mb-4 flex items-center gap-3">
              <span aria-hidden className="grid h-11 w-11 place-items-center rounded-2xl bg-coal text-white"><UserRound size={20} /></span>
              <div><h2 className="font-extrabold tracking-tight">{hostName}</h2>
              <p className="text-xs font-semibold text-leaf-700">{t.kyc}: {s.demo ? t.demoWord : t.verified} · {t.upiPayout}</p></div>
            </div>
            <h2 className="sr-only">{t.profile}</h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex justify-between"><dt className="text-ink/55">{t.name}</dt><dd className="font-semibold">{hostName}</dd></div>
              <div className="flex justify-between"><dt className="text-ink/55">{t.revenueShare}</dt><dd className="font-semibold">{s.revenueSharePct ?? 50}%</dd></div>
              <div className="flex justify-between"><dt className="text-ink/55">{t.payout}</dt><dd className="font-semibold">{t.monthlyToUpi}</dd></div>
              <div className="flex justify-between"><dt className="text-ink/55">{t.sharingHours}</dt><dd className="font-semibold">{s.settings.openTime} – {s.settings.closeTime}</dd></div>
            </dl>
          </Card>
        </>
      )}
    </div>
  );
}
