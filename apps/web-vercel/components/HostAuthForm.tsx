"use client";
import { useEffect, useRef, useState } from "react";
import { Mail, Smartphone } from "lucide-react";
import { Banner, PillButton } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import { API_BASE } from "@/lib/guest";
import { useLang } from "@/components/LanguageProvider";
import { useRole } from "@/components/RoleProvider";
import { fmt } from "@/lib/i18n";

type Tab = "mobile" | "email";
type Step = "details" | "otp" | "profile";

/** Host (owner) signup/login with Mobile WhatsApp OTP or Email OTP.
 *  Email+password login stays on /host as an alternative. */
export default function HostAuthForm({ mode, onDone }: {
  mode: "signup" | "login";
  onDone?: () => void;
}) {
  const { t } = useLang();
  const { setHostSession } = useRole();
  const [tab, setTab] = useState<Tab>("mobile");
  const [step, setStep] = useState<Step>("details");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  function startCountdown() {
    setResendIn(60);
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => setResendIn((s) => {
      if (s <= 1) { if (timer.current) clearInterval(timer.current); return 0; }
      return s - 1;
    }), 1000);
  }
  const inputCls = "mt-1.5 w-full rounded-2xl bg-appbg px-4 py-3 text-base outline-none ring-accent/40 focus:ring-2";
  const validPhone = /^[6-9]\d{9}$/.test(phone.trim());
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  function switchTab(next: Tab) {
    setTab(next); setStep("details"); setCode(""); setError(""); setNotice("");
  }

  async function sendOtp(e?: React.FormEvent) {
    e?.preventDefault(); setError(""); setNotice("");
    if (tab === "mobile") {
      if (!validPhone) { setError(t.invalidMobile); return; }
      if (mode === "signup" && name.trim().length < 2) { setError(t.nameRequired); return; }
      setBusy(true);
      try {
        const res = await fetch(`${API_BASE}/api/otp/request`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: phone.trim() }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || t.genericAuthError);
        setStep("otp"); setNotice(t.otpSentWhatsapp); startCountdown();
      } catch (err) { setError(err instanceof Error ? err.message : t.genericAuthError); }
      finally { setBusy(false); }
    } else {
      if (!validEmail) { setError(t.invalidEmail); return; }
      const supabase = getSupabase();
      if (!supabase) { setError(t.supabaseNotConfigured); return; }
      setBusy(true);
      const { error: err } = await supabase.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: { shouldCreateUser: mode === "signup" },
      });
      setBusy(false);
      if (err) { setError(t.genericAuthError); return; }
      setStep("otp"); setNotice(t.otpSentEmail); startCountdown();
    }
  }

  async function ensureProfile(withDetails: boolean): Promise<boolean> {
    const supabase = getSupabase();
    const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : undefined;
    if (!token) { setError(t.genericAuthError); return false; }
    const res = await fetch("/api/host/ensure-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(withDetails ? { fullName: name.trim(), phone: phone.trim() } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return true;
    if (data.code === "profile_incomplete") { setStep("profile"); setError(""); return false; }
    setError(data.code === "phone_in_use" ? t.phoneInUse : t.genericAuthError);
    return false;
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (!/^\d{6}$/.test(code.trim())) { setError(t.otpWrong); return; }
    setBusy(true);
    try {
      if (tab === "mobile") {
        const vRes = await fetch(`${API_BASE}/api/host/otp/verify`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: phone.trim(), code: code.trim() }),
        });
        const vData = await vRes.json().catch(() => ({}));
        if (!vRes.ok || !vData.phoneToken) throw new Error(vData.message || t.otpWrong);
        const res = await fetch("/api/host/mobile-auth", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            phoneToken: vData.phoneToken, mode,
            ...(mode === "signup" ? { fullName: name.trim(), email: email.trim() || undefined } : {}),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.hostToken) {
          throw new Error(
            data.code === "host_not_found" ? t.hostNotFoundMobile
            : data.code === "email_in_use" ? t.emailInUse
            : data.code === "mobile_login_not_configured" ? t.mobileLoginNotReady
            : t.genericAuthError);
        }
        setHostSession({
          token: data.hostToken, phone: data.phone || phone.trim(),
          name: data.hostName || name.trim(),
          expiresAt: Date.now() + 30 * 24 * 3600 * 1000,
        });
        onDone?.();
      } else {
        const supabase = getSupabase();
        if (!supabase) throw new Error(t.supabaseNotConfigured);
        const { error: err } = await supabase.auth.verifyOtp({
          email: email.trim().toLowerCase(), token: code.trim(), type: "email",
        });
        if (err) throw new Error(t.otpWrong);
        if (await ensureProfile(false)) onDone?.();
      }
    } catch (err) { setError(err instanceof Error ? err.message : t.genericAuthError); }
    finally { setBusy(false); }
  }

  async function completeProfile(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (name.trim().length < 2) { setError(t.nameRequired); return; }
    if (!validPhone) { setError(t.invalidMobile); return; }
    setBusy(true);
    const ok = await ensureProfile(true);
    setBusy(false);
    if (ok) onDone?.();
  }

  return (
    <div>
      <div role="tablist" aria-label={`${t.mobileTab} / ${t.emailTab}`}
        className="grid grid-cols-2 gap-1 rounded-full bg-appbg p-1">
        {([["mobile", t.mobileTab, Smartphone], ["email", t.emailTab, Mail]] as const).map(([key, label, Icon]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key}
            onClick={() => switchTab(key)}
            className={`hd-tap flex items-center justify-center gap-1.5 rounded-full py-2.5 text-sm font-bold transition ${tab === key ? "bg-coal text-white" : "text-ink/60"}`}>
            <Icon size={16} aria-hidden /> {label}
          </button>
        ))}
      </div>

      {error && <Banner key={error} className="mt-3 !rounded-2xl !p-3">{error}</Banner>}
      {notice && !error && <Banner tone="success" className="mt-3 !rounded-2xl !p-3">{notice}</Banner>}

      {step === "details" && (
        <form onSubmit={sendOtp} noValidate>
          {mode === "signup" && (
            <>
              <label htmlFor="host-name" className="mt-4 block text-sm font-semibold">{t.fullName}</label>
              <input id="host-name" type="text" autoComplete="name" value={name}
                onChange={(e) => setName(e.target.value)} className={inputCls} />
            </>
          )}
          {tab === "mobile" ? (
            <>
              <label htmlFor="host-phone" className="mt-4 block text-sm font-semibold">{t.mobileNumber}</label>
              <div className="mt-1.5 flex items-stretch gap-2">
                <span className="grid place-items-center rounded-2xl bg-appbg px-3 font-bold">+91</span>
                <input id="host-phone" type="tel" inputMode="numeric" autoComplete="tel-national"
                  maxLength={10} value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  className={`${inputCls} !mt-0 flex-1`} />
              </div>
              {mode === "signup" && (
                <>
                  <label htmlFor="host-email-opt" className="mt-4 block text-sm font-semibold">{t.emailOptional}</label>
                  <input id="host-email-opt" type="email" autoComplete="email" value={email}
                    onChange={(e) => setEmail(e.target.value)} className={inputCls} />
                </>
              )}
            </>
          ) : (
            <>
              <label htmlFor="host-email" className="mt-4 block text-sm font-semibold">{t.email}</label>
              <input id="host-email" type="email" autoComplete="email" value={email}
                onChange={(e) => setEmail(e.target.value)} className={inputCls} />
            </>
          )}
          <PillButton loading={busy} className="mt-5">
            {mode === "signup" ? t.signUp : tab === "mobile" ? t.sendOtpWhatsapp : t.sendOtpEmail}
          </PillButton>
          {mode === "signup" && (
            <p className="mt-2.5 text-center text-xs text-ink/50">{t.signupOtpNote}</p>
          )}
        </form>
      )}

      {step === "otp" && (
        <form onSubmit={verify} noValidate>
          <label htmlFor="host-otp" className="mt-4 block text-sm font-semibold">{t.hostEnterOtp}</label>
          <input id="host-otp" type="text" inputMode="numeric" autoComplete="one-time-code"
            maxLength={6} value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className={`${inputCls} text-center text-xl font-extrabold tracking-[0.35em]`} />
          <PillButton loading={busy} className="mt-5">{t.verifyAndContinue}</PillButton>
          <p className="mt-3 text-center text-sm">
            <button type="button" disabled={busy || resendIn > 0} onClick={() => sendOtp()}
              className="font-semibold text-ink/70 underline disabled:opacity-40">
              {resendIn > 0 ? fmt(t.resendOtpIn, { sec: resendIn }) : t.hostResendOtp}
            </button>
          </p>
        </form>
      )}

      {step === "profile" && (
        <form onSubmit={completeProfile} noValidate>
          <h3 className="mt-4 font-extrabold tracking-tight">{t.finishProfile}</h3>
          <p className="text-sm text-ink/55">{t.finishProfileSub}</p>
          <label htmlFor="host-name2" className="mt-4 block text-sm font-semibold">{t.fullName}</label>
          <input id="host-name2" type="text" autoComplete="name" value={name}
            onChange={(e) => setName(e.target.value)} className={inputCls} />
          <label htmlFor="host-phone2" className="mt-4 block text-sm font-semibold">{t.mobileNumber}</label>
          <div className="mt-1.5 flex items-stretch gap-2">
            <span className="grid place-items-center rounded-2xl bg-appbg px-3 font-bold">+91</span>
            <input id="host-phone2" type="tel" inputMode="numeric" autoComplete="tel-national"
              maxLength={10} value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
              className={`${inputCls} !mt-0 flex-1`} />
          </div>
          <PillButton loading={busy} className="mt-5">{t.completeSignup}</PillButton>
        </form>
      )}
    </div>
  );
}
