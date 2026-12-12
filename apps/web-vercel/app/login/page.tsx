"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { dict, type Lang } from "@/lib/i18n";
import { PACKS, type PackId } from "@/lib/packs";

const API = (process.env.NEXT_PUBLIC_API_BASE_URL || "https://api.hotspotde.in").replace(/\/$/, "");
const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
type Step = "phone" | "otp" | "pack" | "done";

function LoginInner() {
  const params = useSearchParams();
  const sessionId = params.get("session") || "";
  const [lang, setLang] = useState<Lang>("en");
  const t = dict[lang];
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState(""); const [code, setCode] = useState("");
  const [guestToken, setGuestToken] = useState(""); const [packId, setPackId] = useState<PackId>("hour1");
  const [upiId, setUpiId] = useState(""); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(""); const [secondsLeft, setSecondsLeft] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("hotspotde-lang") as Lang | null;
    if (saved && saved in dict) setLang(saved);
  }, []);
  useEffect(() => { localStorage.setItem("hotspotde-lang", lang); document.documentElement.lang = lang === "en" ? "en" : lang === "hi" ? "hi" : "bn"; }, [lang]);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const pack = useMemo(() => PACKS.find((p) => p.id === packId)!, [packId]);
  const validPhone = /^[6-9]\d{9}$/.test(phone);

  async function requestOtp(e?: React.FormEvent) {
    e?.preventDefault(); setError("");
    if (!validPhone) return setError(t.invalidMobile);
    setBusy(true);
    try {
      if (DEMO) { await new Promise((r) => setTimeout(r, 600)); }
      else {
        const res = await fetch(`${API}/api/otp/request`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, sessionId }) });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || t.errorGeneric);
      }
      setStep("otp");
    } catch (err) { setError(err instanceof Error ? err.message : t.errorGeneric); }
    finally { setBusy(false); }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (!/^\d{6}$/.test(code)) return setError(t.invalidOtp);
    setBusy(true);
    try {
      if (DEMO) { await new Promise((r) => setTimeout(r, 600)); setGuestToken("demo-guest-token"); }
      else {
        const res = await fetch(`${API}/api/otp/verify`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, code, sessionId }) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.guestToken) throw new Error(data.error || t.errorGeneric);
        setGuestToken(data.guestToken);
      }
      setStep("pack");
    } catch (err) { setError(err instanceof Error ? err.message : t.errorGeneric); }
    finally { setBusy(false); }
  }

  async function checkout(e: React.FormEvent) {
    e.preventDefault(); setError(""); setBusy(true);
    try {
      // Payment: free pack skips payment. Paid packs use a mock UPI reference here;
      // production: create a Razorpay order server-side, open Razorpay Checkout with
      // NEXT_PUBLIC_RAZORPAY_KEY_ID, and only approve after /api/payments/razorpay-webhook
      // (or signature-verified verify call) confirms payment. See README.
      let paymentRef = pack.priceInr === 0 ? `free-${Date.now()}` : `mock-upi-${Date.now()}`;
      if (DEMO) { await new Promise((r) => setTimeout(r, 700)); }
      else {
        const res = await fetch(`${API}/nds/approve`, { method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${guestToken}` },
          body: JSON.stringify({ sessionId, packId, paymentRef, upiId: upiId || undefined }) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || t.errorGeneric);
        if (data.paymentRef) paymentRef = data.paymentRef;
      }
      setSecondsLeft(pack.durationMinutes * 60); setStep("done");
      timer.current = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    } catch (err) { setError(err instanceof Error ? err.message : t.errorGeneric); }
    finally { setBusy(false); }
  }

  const mmss = `${String(Math.floor(secondsLeft / 3600)).padStart(2, "0")}:${String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, "0")}:${String(secondsLeft % 60).padStart(2, "0")}`;
  const inputCls = "w-full rounded-xl border border-leaf-100 bg-white px-4 py-3 text-lg tracking-wide";
  const btnCls = "w-full rounded-xl bg-leaf-600 px-4 py-3.5 font-semibold text-white disabled:opacity-50";

  return (
    <div className="mx-auto max-w-md pt-4">
      <div className="flex items-start justify-between gap-3">
        <div><h1 className="text-2xl font-bold">{t.welcome}</h1><p className="text-sm text-ink/60">{t.tagline}</p></div>
        <LanguageSwitcher lang={lang} setLang={setLang} />
      </div>
      {DEMO && <p className="mt-3 inline-block rounded-full bg-marigold-400/30 px-3 py-1 text-xs font-bold text-marigold-500">{t.demoBadge} — any OTP works</p>}
      {!sessionId && !DEMO && <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">{t.sessionMissing}</p>}
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-200">{error}</p>}

      <div className="mt-5 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
        {step === "phone" && (
          <form onSubmit={requestOtp} noValidate>
            <h2 className="font-semibold">{t.enterMobile}</h2><p className="mt-1 text-sm text-ink/60">{t.mobileHint}</p>
            <label htmlFor="phone" className="mt-4 block text-sm font-medium">{t.mobileLabel}</label>
            <div className="mt-1 flex items-center gap-2"><span className="rounded-xl bg-leaf-50 px-3 py-3 font-medium">+91</span>
              <input id="phone" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} placeholder="98765 43210" className={inputCls} aria-invalid={phone.length > 0 && !validPhone} /></div>
            <button disabled={busy} className={`${btnCls} mt-4`}>{busy ? t.sending : t.sendOtp}</button>
          </form>
        )}
        {step === "otp" && (
          <form onSubmit={verifyOtp} noValidate>
            <h2 className="font-semibold">{t.enterOtp}</h2><p className="mt-1 text-sm text-ink/60">{t.otpHint} (+91 {phone})</p>
            <label htmlFor="otp" className="mt-4 block text-sm font-medium">{t.otpLabel}</label>
            <input id="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="••••••" className={`${inputCls} mt-1 text-center text-2xl tracking-[0.5em]`} />
            <button disabled={busy} className={`${btnCls} mt-4`}>{busy ? t.verifying : t.verify}</button>
            <div className="mt-3 flex justify-between text-sm">
              <button type="button" className="text-leaf-600 underline" onClick={() => setStep("phone")}>{t.changeNumber}</button>
              <button type="button" className="text-leaf-600 underline" onClick={() => requestOtp()}>{t.resend}</button>
            </div>
          </form>
        )}
        {step === "pack" && (
          <form onSubmit={checkout}>
            <h2 className="font-semibold">{t.choosePack}</h2>
            <fieldset className="mt-3 space-y-2"><legend className="sr-only">{t.choosePack}</legend>
              {PACKS.map((p) => (
                <label key={p.id} className={`flex cursor-pointer items-center justify-between rounded-2xl border p-4 ${packId === p.id ? "border-leaf-600 bg-leaf-50 ring-1 ring-leaf-600" : "border-leaf-100"}`}>
                  <span className="flex items-center gap-3">
                    <input type="radio" name="pack" value={p.id} checked={packId === p.id} onChange={() => setPackId(p.id)} className="h-5 w-5 accent-[#17613a]" />
                    <span><span className="font-semibold">{t[p.labelKey]}{p.subKey ? ` · ${t[p.subKey]}` : ""}</span>
                    <span className="block text-xs text-ink/55">{t.unlimited}{p.id === "hour1" ? ` · ${t.mostPopular}` : ""}</span></span>
                  </span>
                  <span className="text-xl font-bold text-leaf-700">{p.priceInr === 0 ? "₹0" : `₹${p.priceInr}`}</span>
                </label>
              ))}
            </fieldset>
            {pack.priceInr > 0 && (<>
              <p className="mt-4 text-sm text-ink/60">{t.upiHint}</p>
              <label htmlFor="upi" className="mt-2 block text-sm font-medium">{t.upiId}</label>
              <input id="upi" value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="yourname@okhdfcbank" className={`${inputCls} mt-1 text-base`} autoComplete="off" />
            </>)}
            <button disabled={busy} className={`${btnCls} mt-4`}>{busy ? t.processing : pack.priceInr === 0 ? t.startFree : `${t.payUpi} · ₹${pack.priceInr}`}</button>
          </form>
        )}
        {step === "done" && (
          <div className="text-center" aria-live="polite">
            <p aria-hidden className="text-5xl">✅</p>
            <h2 className="mt-2 text-xl font-bold text-leaf-700">{t.connected}</h2>
            <p className="mt-1 text-sm text-ink/60">{t.connectedHint}</p>
            <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-ink/50">{t.timeLeft}</p>
            <p className="font-mono text-4xl font-bold tabular-nums">{mmss}</p>
          </div>
        )}
      </div>
      <p className="mt-4 text-center text-xs text-ink/50">{t.terms}</p>
      <p className="mt-2 text-center text-sm"><a href="/host" className="font-medium text-leaf-600 underline">{t.hostLink}</a></p>
    </div>
  );
}
export default function LoginPage() {
  return <Suspense fallback={<p className="pt-10 text-center text-ink/50">Loading…</p>}><LoginInner /></Suspense>;
}
