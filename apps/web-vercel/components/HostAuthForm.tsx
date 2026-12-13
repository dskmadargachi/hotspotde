"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Mail, MailCheck, Smartphone, UserRound } from "lucide-react";
import { Banner, PillButton } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import { API_BASE } from "@/lib/guest";
import { useLang } from "@/components/LanguageProvider";
import { useRole } from "@/components/RoleProvider";
import { fmt } from "@/lib/i18n";

type Tab = "mobile" | "email";
type Step = "details" | "otp" | "confirmEmail" | "exists" | "profile";

/** Host (owner) SIGN-UP only. Login is password-only on /host.
 *  - Mobile tab: name + number + password, confirmed by WhatsApp OTP.
 *  - Email tab: name + number + email + password, confirmed by the
 *    Supabase confirmation EMAIL LINK (no OTP anywhere).
 *  Existing mobile/email shows "already have an account" with
 *  Log in / Forgot password actions. */
export default function HostAuthForm({ onDone }: { onDone?: () => void }) {
  const { t } = useLang();
  const { setHostSession } = useRole();
  const [tab, setTab] = useState<Tab>("mobile");
  const [step, setStep] = useState<Step>("details");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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

  function validateDetails(): boolean {
    if (name.trim().length < 2) { setError(t.nameRequired); return false; }
    if (!validPhone) { setError(t.invalidMobile); return false; }
    if (tab === "email" && !validEmail) { setError(t.invalidEmail); return false; }
    if (tab === "mobile" && email.trim() && !validEmail) { setError(t.invalidEmail); return false; }
    if (password.length < 8) { setError(t.signupPasswordTooShort); return false; }
    if (password !== confirm) { setError(t.signupPasswordsDontMatch); return false; }
    return true;
  }

  /** Returns true if an account already exists (shows exists screen). */
  async function checkExisting(): Promise<boolean> {
    try {
      const res = await fetch("/api/host/check-account", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: phone.trim(),
          ...(email.trim() ? { email: email.trim().toLowerCase() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.exists) { setStep("exists"); return true; }
    } catch { /* pre-check is best-effort; server enforces again */ }
    return false;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setNotice("");
    if (!validateDetails()) return;
    setBusy(true);
    try {
      if (await checkExisting()) return;
      if (tab === "mobile") {
        const res = await fetch(`${API_BASE}/api/otp/request`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: phone.trim() }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || t.genericAuthError);
        setStep("otp"); setNotice(t.otpSentWhatsapp); startCountdown();
      } else {
        const supabase = getSupabase();
        if (!supabase) { setError(t.supabaseNotConfigured); return; }
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/host`,
            data: { full_name: name.trim(), phone: phone.trim() },
          },
        });
        if (err) {
          const m = err.message.toLowerCase();
          if (m.includes("already") || m.includes("registered")) { setStep("exists"); return; }
          if (m.includes("password")) { setError(t.signupPasswordTooShort); return; }
          throw new Error(t.genericAuthError);
        }
        // Supabase hides existing confirmed users: user returned with no
        // identities means the email is already registered.
        if (data.user && (data.user.identities?.length ?? 0) === 0) { setStep("exists"); return; }
        if (data.session) {
          // Email confirmation disabled in Supabase: account is live now.
          if (await ensureProfile(true)) onDone?.();
          return;
        }
        setStep("confirmEmail"); startCountdown();
      }
    } catch (err) { setError(err instanceof Error ? err.message : t.genericAuthError); }
    finally { setBusy(false); }
  }

  async function resendOtp() {
    setError(""); setBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/otp/request`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phone.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || t.genericAuthError);
      setNotice(t.otpSentWhatsapp); startCountdown();
    } catch (err) { setError(err instanceof Error ? err.message : t.genericAuthError); }
    finally { setBusy(false); }
  }

  async function resendConfirmation() {
    const supabase = getSupabase();
    if (!supabase) { setError(t.supabaseNotConfigured); return; }
    setError(""); setBusy(true);
    const { error: err } = await supabase.auth.resend({
      type: "signup", email: email.trim().toLowerCase(),
      options: { emailRedirectTo: `${window.location.origin}/host` },
    });
    setBusy(false);
    if (err) { setError(t.genericAuthError); return; }
    setNotice(t.resendConfirmationSent); startCountdown();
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
    if (data.code === "account_exists") { setStep("exists"); return false; }
    if (data.code === "profile_incomplete") { setStep("profile"); setError(""); return false; }
    setError(t.genericAuthError);
    return false;
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (!/^\d{6}$/.test(code.trim())) { setError(t.otpWrong); return; }
    setBusy(true);
    try {
      const vRes = await fetch(`${API_BASE}/api/host/otp/verify`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phone.trim(), code: code.trim() }),
      });
      const vData = await vRes.json().catch(() => ({}));
      if (!vRes.ok || !vData.phoneToken) throw new Error(vData.message || t.otpWrong);
      const res = await fetch("/api/host/mobile-auth", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phoneToken: vData.phoneToken, mode: "signup",
          fullName: name.trim(), password,
          email: email.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.code === "account_exists") { setStep("exists"); return; }
      if (!res.ok || !data.hostToken) {
        throw new Error(data.code === "mobile_login_not_configured" ? t.mobileLoginNotReady : t.genericAuthError);
      }
      setHostSession({
        token: data.hostToken, phone: data.phone || phone.trim(),
        name: data.hostName || name.trim(),
        expiresAt: Date.now() + 30 * 24 * 3600 * 1000,
      });
      onDone?.();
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

  const passwordField = (id: string, label: string, value: string, set: (v: string) => void, autoComplete: string) => (
    <>
      <label htmlFor={id} className="mt-4 block text-sm font-semibold">{label}</label>
      <div className="relative">
        <input id={id} type={showPassword ? "text" : "password"} autoComplete={autoComplete}
          value={value} onChange={(e) => set(e.target.value)} className={`${inputCls} pr-12`} />
        <button type="button" aria-label={showPassword ? t.hidePassword : t.showPassword}
          onClick={() => setShowPassword((v) => !v)}
          className="hd-tap absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-ink/50 hover:bg-black/5">
          {showPassword ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
        </button>
      </div>
    </>
  );

  const phoneField = (id: string) => (
    <>
      <label htmlFor={id} className="mt-4 block text-sm font-semibold">{t.mobileNumber}</label>
      <div className="mt-1.5 flex items-stretch gap-2">
        <span className="grid place-items-center rounded-2xl bg-appbg px-3 font-bold">+91</span>
        <input id={id} type="tel" inputMode="numeric" autoComplete="tel-national"
          maxLength={10} value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
          className={`${inputCls} !mt-0 flex-1`} />
      </div>
    </>
  );

  if (step === "exists") {
    return (
      <div className="py-2 text-center">
        <span aria-hidden className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-appbg">
          <UserRound size={26} />
        </span>
        <h3 className="mt-3 text-lg font-extrabold tracking-tight">{t.accountExistsTitle}</h3>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink/55">{t.accountExistsText}</p>
        <Link href="/host" className="hd-tap mt-5 flex w-full items-center justify-center rounded-full bg-coal py-3.5 font-bold text-white hover:bg-black">
          {t.goToLogin}
        </Link>
        <Link href="/host?forgot=1" className="hd-tap mt-2.5 flex w-full items-center justify-center rounded-full bg-ink/5 py-3 text-sm font-bold text-ink/75">
          {t.forgotPasswordShort}
        </Link>
      </div>
    );
  }

  if (step === "confirmEmail") {
    return (
      <div className="py-2">
        <div className="text-center">
          <span aria-hidden className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-leaf-700">
            <MailCheck size={26} />
          </span>
          <h3 className="mt-3 text-lg font-extrabold tracking-tight">{t.checkInboxTitle}</h3>
          <p className="mx-auto mt-1 max-w-sm text-sm text-ink/55">{t.checkInboxText}</p>
          <p className="mt-2 break-all text-sm font-bold">{email.trim().toLowerCase()}</p>
          <p className="mx-auto mt-2 max-w-sm rounded-2xl bg-appbg px-3.5 py-2.5 text-xs font-semibold text-ink/60">
            {t.confirmationNotWhatsapp}
          </p>
        </div>
        {error && <Banner key={error} className="mt-3 !rounded-2xl !p-3">{error}</Banner>}
        {notice && !error && <Banner tone="success" className="mt-3 !rounded-2xl !p-3">{notice}</Banner>}
        <div className="mt-4 rounded-2xl bg-appbg px-4 py-3 text-sm">
          <p className="font-bold">{t.mailNotComing}</p>
          <p className="mt-0.5 text-ink/55">{t.mailNotComingTips}</p>
        </div>
        <button type="button" disabled={busy || resendIn > 0} onClick={resendConfirmation}
          className="hd-tap mt-4 w-full rounded-full bg-coal py-3.5 font-bold text-white disabled:opacity-40">
          {resendIn > 0 ? fmt(t.resendConfirmationIn, { sec: resendIn }) : t.resendConfirmation}
        </button>
        <p className="mt-3 text-center text-sm text-ink/55">{t.confirmThenLogin}</p>
        <div className="mt-3 flex items-center justify-center gap-4 text-sm font-semibold">
          <button type="button" onClick={() => { setStep("details"); setNotice(""); setError(""); }}
            className="text-ink/70 underline">{t.changeEmail}</button>
          <Link href="/host" className="text-ink/70 underline">{t.goToLogin}</Link>
        </div>
      </div>
    );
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
        <form onSubmit={submit} noValidate>
          <label htmlFor="host-name" className="mt-4 block text-sm font-semibold">{t.fullName}</label>
          <input id="host-name" type="text" autoComplete="name" value={name}
            onChange={(e) => setName(e.target.value)} className={inputCls} />
          {phoneField("host-phone")}
          <label htmlFor="host-email" className="mt-4 block text-sm font-semibold">
            {tab === "email" ? t.email : t.emailOptional}
          </label>
          <input id="host-email" type="email" autoComplete="email" value={email}
            onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          {passwordField("host-password", t.createPassword, password, setPassword, "new-password")}
          <p className="mt-1.5 text-xs text-ink/50">{t.passwordHint}</p>
          {passwordField("host-confirm", t.confirmPasswordLabel, confirm, setConfirm, "new-password")}
          <PillButton loading={busy} className="mt-5">{t.signUp}</PillButton>
          <p className="mt-2.5 text-center text-xs text-ink/50">
            {tab === "mobile" ? t.signupMobileNote : t.signupEmailNote}
          </p>
        </form>
      )}

      {step === "otp" && (
        <form onSubmit={verifyOtp} noValidate>
          <label htmlFor="host-otp" className="mt-4 block text-sm font-semibold">{t.hostEnterOtp}</label>
          <input id="host-otp" type="text" inputMode="numeric" autoComplete="one-time-code"
            maxLength={6} value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className={`${inputCls} text-center text-xl font-extrabold tracking-[0.35em]`} />
          <PillButton loading={busy} className="mt-5">{t.verifyAndContinue}</PillButton>
          <p className="mt-3 text-center text-sm">
            <button type="button" disabled={busy || resendIn > 0} onClick={resendOtp}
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
          {phoneField("host-phone2")}
          <PillButton loading={busy} className="mt-5">{t.completeSignup}</PillButton>
        </form>
      )}
    </div>
  );
}
