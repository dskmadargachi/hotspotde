"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLang } from "@/components/LanguageProvider";
import { friendlyCaught, friendlyError } from "@/lib/errors";
import { PACKS, type PackId } from "@/lib/packs";
import { CheckCircle2, MessageCircle } from "lucide-react";
import RoleGate from "@/components/RoleGate";
import PackTiles from "@/components/PackTiles";
import { useLivePacks } from "@/components/useLivePacks";
import { useRole } from "@/components/RoleProvider";
import { guestTokenClaims, makeGuestSession } from "@/lib/roles";
import { fmt } from "@/lib/i18n";
import { Banner, Card, PageHead, PillButton, PillLink, Stepper } from "@/components/ui";
import { Skeleton } from "@/components/motion";

const API = (process.env.NEXT_PUBLIC_API_BASE_URL || "https://hotspotde-api.rajesh-b8a.workers.dev").replace(/\/$/, "");
type Step = "phone" | "otp" | "pack" | "pay" | "done";

function LoginInner() {
  const params = useSearchParams();
  const sessionId = params.get("session") || "";
  const { lang, t } = useLang();
  const { guestSession, guestPhone, setGuestSession } = useRole();
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState(""); const [code, setCode] = useState("");
  const [guestToken, setGuestToken] = useState("");
  const packParam = params.get("pack");
  const wantsCheckout = params.get("checkout") === "1" && PACKS.some((p) => p.id === packParam);
  const [packId, setPackId] = useState<PackId>(PACKS.some((p) => p.id === packParam) ? (packParam as PackId) : "gb2");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(""); const [secondsLeft, setSecondsLeft] = useState(0);
  const [resendIn, setResendIn] = useState(0); // seconds until OTP resend is allowed (1/min)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  // Proactive help: tell the floating chatbot when the user gets stuck,
  // so it can explain why and what to do (once per error, dismissible).
  useEffect(() => {
    if (error) window.dispatchEvent(new CustomEvent("hd-stuck", { detail: error }));
  }, [error]);
  useEffect(() => {
    const id = setInterval(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, []);

  // A verified guest stays logged in: coming back here (any tab, refresh)
  // resumes at pack choice instead of asking for OTP again. Only a new
  // captive session (different sessionId in the URL) needs a fresh OTP,
  // because the token is bound to the session it was issued for.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current) return;
    if (guestSession) {
      resumed.current = true;
      setPhone(guestSession.phone);
      setGuestToken(guestSession.token);
      const bound = guestTokenClaims(guestSession.token).sessionId;
      if (!sessionId || !bound || bound === sessionId) {
        const chosen = PACKS.find((p) => p.id === packParam);
        setStep(wantsCheckout && chosen && chosen.priceInr > 0 ? "pay" : "pack");
      }
    } else if (guestPhone) {
      setPhone((prev) => prev || guestPhone);
    }
  }, [guestSession, guestPhone, sessionId, wantsCheckout, packParam]);

  const livePacks = useLivePacks();
  const pack = useMemo(() => livePacks.find((p) => p.id === packId) ?? PACKS.find((p) => p.id === packId)!, [livePacks, packId]);
  const validPhone = /^[6-9]\d{9}$/.test(phone);

  async function requestOtp(e?: React.FormEvent) {
    e?.preventDefault(); setError("");
    if (!validPhone) return setError(t.invalidMobile);
    setBusy(true);
    try {
      {
        const res = await fetch(`${API}/api/otp/request`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, sessionId }), signal: AbortSignal.timeout(20000) });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "generic");
      }
      setResendIn(60); setStep("otp");
    } catch (err) { setError(friendlyCaught(err, lang)); }
    finally { setBusy(false); }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (!/^\d{6}$/.test(code)) return setError(t.invalidOtp);
    setBusy(true);
    try {
      let token = "";
      {
        const res = await fetch(`${API}/api/otp/verify`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, code, sessionId }), signal: AbortSignal.timeout(20000) });
        const data = await res.json().catch(() => ({}));
        token = data.guestToken ?? data.token;
        if (!res.ok || !token) throw new Error(data.error || "generic");
      }
      setGuestToken(token);
      // Persist phone + token so navigation/refresh keeps the guest
      // logged in until explicit logout or real token expiry.
      setGuestSession(makeGuestSession(phone, token));
      if (wantsCheckout && pack.priceInr === 0 && sessionId) {
        // Tapped Free trial on /packs: start it right away, no second tap.
        setStep("pack");
        void checkout(undefined, pack.id, token);
      } else {
        setStep(wantsCheckout && pack.priceInr > 0 ? "pay" : "pack");
      }
    } catch (err) { setError(friendlyCaught(err, lang)); }
    finally { setBusy(false); }
  }

  async function checkout(e?: React.FormEvent, chosenId?: PackId, tokenOverride?: string) {
    e?.preventDefault(); setError("");
    const pack = livePacks.find((p) => p.id === (chosenId ?? packId)) ?? PACKS.find((p) => p.id === (chosenId ?? packId))!;
    if (!sessionId) { setError(friendlyError("session_not_found", lang)); return; }
    const token = tokenOverride ?? guestToken;
    if (!token) { setGuestSession(null); setError(friendlyError("unauthorized", lang)); setStep("phone"); return; }
    setBusy(true);
    try {
      // Payment: free pack skips payment. Paid packs use a mock UPI reference here;
      // production: create a Razorpay order server-side, open Razorpay Checkout with
      // NEXT_PUBLIC_RAZORPAY_KEY_ID, and only approve after /api/payments/razorpay-webhook
      // (or signature-verified verify call) confirms payment. See README.
      let serverSeconds: number | undefined;
      let paymentRef = `${pack.priceInr === 0 ? "free" : "mock-upi"}-${sessionId}-${pack.id}`;
      {
        const res = await fetch(`${API}/nds/approve`, { method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ sessionId, packId: pack.id, paymentRef }), signal: AbortSignal.timeout(20000) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "generic");
        if (data.paymentRef) paymentRef = data.paymentRef;
        if (typeof data.secondsRemaining === "number") serverSeconds = data.secondsRemaining;
      }
      setSecondsLeft(serverSeconds ?? pack.validityMinutes * 60); setStep("done");
      if (timer.current) clearInterval(timer.current);
      timer.current = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    } catch (err) { setError(friendlyCaught(err, lang)); }
    finally { setBusy(false); }
  }

  // Tap a pack tile = checkout that pack right away: free trial starts
  // immediately, paid packs open the payment step. No scrolling to a
  // separate button.
  function tapPack(id: PackId) {
    if (busy) return;
    setPackId(id); setError("");
    const chosen = livePacks.find((p) => p.id === id) ?? PACKS.find((p) => p.id === id)!;
    if (chosen.priceInr === 0) void checkout(undefined, id);
    else setStep("pay");
  }

  const mmss = `${String(Math.floor(secondsLeft / 3600)).padStart(2, "0")}:${String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, "0")}:${String(secondsLeft % 60).padStart(2, "0")}`;
  const inputCls = "w-full rounded-2xl bg-appbg px-4 py-3.5 text-lg font-medium tracking-wide outline-none ring-accent/40 focus:ring-2";

  return (
    <div className="hd-fade-up space-y-3">
      {step !== "pack" && step !== "pay" && (
        <PageHead eyebrow={t.tagline} title={t.welcome} subtitle={t.heroLoginSub} icon={MessageCircle} />
      )}
      <RoleGate>
      <Stepper steps={[t.stepNumber, t.stepOtp, t.stepPack, t.stepOnline]} current={step === "phone" ? 0 : step === "otp" ? 1 : step === "done" ? 3 : 2} />
      {!sessionId && step === "pack" && (
        <p className="rounded-2xl bg-white px-4 py-2.5 text-[13px] font-medium leading-snug text-ink/60">{t.noWifiShort}</p>
      )}
      {error && <Banner key={error}>{error}</Banner>}

      <Card className={step === "pack" || step === "pay" ? "!p-4" : ""}>
        <div key={step} className="hd-fade-up">
        {step === "phone" && (
          <form onSubmit={requestOtp} noValidate>
            <h2 className="text-lg font-bold tracking-tight">{t.enterMobile}</h2><p className="mt-1 text-sm text-ink/65">{t.mobileHint}</p>
            <label htmlFor="phone" className="mt-5 block text-sm font-semibold">{t.mobileLabel}</label>
            <div className="mt-1.5 flex items-center gap-2"><span className="rounded-2xl bg-appbg px-3.5 py-3.5 font-bold">+91</span>
              <input id="phone" autoFocus inputMode="numeric" autoComplete="tel" maxLength={10} value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} placeholder="98765 43210" className={inputCls} aria-invalid={phone.length > 0 && !validPhone} /></div>
            <PillButton loading={busy} className="mt-5">{busy ? t.sending : t.sendOtp}</PillButton>
          </form>
        )}
        {step === "otp" && (
          <form onSubmit={verifyOtp} noValidate>
            <h2 className="text-lg font-bold tracking-tight">{t.enterOtp}</h2><p className="mt-1 text-sm text-ink/65">{t.otpHint} (+91 {phone})</p>
            <label htmlFor="otp" className="mt-5 block text-sm font-semibold">{t.otpLabel}</label>
            <input id="otp" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="••••••" className={`${inputCls} mt-1.5 text-center text-2xl tracking-[0.5em]`} />
            <PillButton loading={busy} className="mt-5">{busy ? t.verifying : t.verify}</PillButton>
            <div className="mt-4 flex justify-between text-sm font-semibold">
              <button type="button" className="text-ink/70 underline" onClick={() => setStep("phone")}>{t.changeNumber}</button>
              <button type="button" disabled={busy || resendIn > 0} className="text-ink/70 underline disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline" onClick={() => requestOtp()}>{resendIn > 0 ? `${t.resend} (${resendIn}s)` : t.resend}</button>
            </div>
            {resendIn > 0 && (
              <div aria-hidden className="mt-3 h-1 overflow-hidden rounded-full bg-appbg">
                <div className="hd-progress-anim h-full rounded-full bg-leaf-500" style={{ width: `${(resendIn / 60) * 100}%` }} />
              </div>
            )}
          </form>
        )}
        {step === "pack" && (
          <div>
            <h2 className="text-base font-bold tracking-tight">{t.choosePack}</h2>
            {guestSession && (
              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-sm text-ink/65">
                <span>{fmt(t.loggedInAs, { phone: `+91 ${guestSession.phone.slice(0, 2)}•••••${guestSession.phone.slice(-3)}` })}</span>
                <button type="button" className="font-semibold text-ink/70 underline"
                  onClick={() => { setGuestSession(null); setGuestToken(""); setCode(""); setStep("phone"); }}>{t.changeNumber}</button>
              </p>
            )}
            <div className="mt-2.5">
              <PackTiles selectedId={packId} onSelect={tapPack} busyId={busy ? packId : null} />
            </div>
            {busy && <p className="mt-3 text-center text-sm font-semibold text-ink/60" aria-live="polite">{t.processing}</p>}
          </div>
        )}
        {step === "pay" && (
          <form onSubmit={checkout}>
            <h2 className="text-lg font-bold tracking-tight">{t.paymentTitle}</h2>
            <div className="mt-3 flex items-center justify-between rounded-3xl bg-coal p-4 text-white">
              <span>
                <span className="block text-xl font-extrabold tracking-tight">{t[pack.labelKey]}</span>
                <span className="block text-xs text-white/60">30 Mbps · {pack.id === "gb10" ? t.useWithin7d : t.useWithin24h} · {t.oneDevice}</span>
              </span>
              <span className="text-2xl font-extrabold tracking-tight">₹{pack.priceInr}</span>
            </div>
            <PillButton loading={busy} className="mt-5">{busy ? t.processing : fmt(t.payAmount, { amount: pack.priceInr })}</PillButton>
            <p className="mt-2.5 text-center text-[13px] text-ink/65">{t.payLine}</p>
            <p className="mt-3 text-center">
              <button type="button" className="text-sm font-semibold text-ink/70 underline" onClick={() => { setError(""); setStep("pack"); }}>← {t.backToPacks}</button>
            </p>
          </form>
        )}
        {step === "done" && (
          <div className="py-2 text-center" aria-live="polite">
            <CheckCircle2 aria-hidden size={56} className="hd-check-pop mx-auto text-leaf-600" strokeWidth={1.8} />
            <h2 className="mt-3 text-xl font-bold tracking-tight">{t.connected}</h2>
            <p className="mt-1 text-sm text-ink/65">{t.connectedHint}</p>
            <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.14em] text-ink/65">{t.timeLeft}</p>
            <p className="mt-1 font-mono text-4xl font-bold tabular-nums tracking-tight">{mmss}</p>
            <p className="mx-auto mt-3 max-w-[34ch] text-sm text-ink/65">{t.startBrowsing}</p>
            <PillLink href="/my" className="mt-5 text-left">{t.goMyWifi}</PillLink>
          </div>
        )}
        </div>
      </Card>
      <p className="px-2 text-center text-xs leading-relaxed text-ink/65">{t.terms}{" "}
        <a href="/privacy" className="font-semibold underline">{t.privacy}</a> · <a href="/terms" className="font-semibold underline">{t.termsWord}</a>
      </p>
      </RoleGate>
    </div>
  );
}
export default function LoginPage() {
  return <Suspense fallback={<div className="space-y-5 pt-2" aria-busy="true"><Skeleton className="h-16" /><Skeleton className="h-64" /></div>}><LoginInner /></Suspense>;
}
