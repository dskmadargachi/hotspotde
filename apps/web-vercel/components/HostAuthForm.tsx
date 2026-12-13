"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, MailCheck, UserRound } from "lucide-react";
import { Banner, PillButton } from "@/components/ui";
import { getSupabase } from "@/lib/supabase";
import { useLang } from "@/components/LanguageProvider";
import { fmt } from "@/lib/i18n";

type Step = "details" | "confirmEmail" | "exists" | "profile";

/** Host (owner) SIGN-UP: ONE single form — name, email, mobile,
 *  password, confirm password, one Sign up button. No tabs, no OTP:
 *  a confirmation EMAIL LINK goes to their inbox. Login (password-only)
 *  is the first screen on /host, with Create account + Forgot password
 *  below it. Existing email/mobile shows "already have an account". */
export default function HostAuthForm({ onDone }: { onDone?: () => void }) {
  const { t } = useLang();
  const [step, setStep] = useState<Step>("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
  const inputCls = "mt-1 w-full rounded-2xl bg-appbg px-3.5 py-2.5 text-base outline-none ring-accent/40 focus:ring-2";
  const labelCls = "mt-3 block text-sm font-semibold";
  const validPhone = /^[6-9]\d{9}$/.test(phone.trim());
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  function validate(): boolean {
    if (name.trim().length < 2) { setError(t.nameRequired); return false; }
    if (!validEmail) { setError(t.invalidEmail); return false; }
    if (!validPhone) { setError(t.invalidMobile); return false; }
    if (password.length < 8) { setError(t.signupPasswordTooShort); return false; }
    if (password !== confirm) { setError(t.signupPasswordsDontMatch); return false; }
    return true;
  }

  async function checkExisting(): Promise<boolean> {
    try {
      const res = await fetch("/api/host/check-account", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phone.trim(), email: email.trim().toLowerCase() }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.exists) { setStep("exists"); return true; }
    } catch { /* best-effort; server enforces again */ }
    return false;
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

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setNotice("");
    if (!validate()) return;
    setBusy(true);
    try {
      if (await checkExisting()) return;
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
      if (data.user && (data.user.identities?.length ?? 0) === 0) { setStep("exists"); return; }
      if (data.session) {
        // Email confirmation disabled in Supabase: account is live now.
        if (await ensureProfile(true)) onDone?.();
        return;
      }
      setStep("confirmEmail"); startCountdown();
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

  async function completeProfile(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (name.trim().length < 2) { setError(t.nameRequired); return; }
    if (!validPhone) { setError(t.invalidMobile); return; }
    setBusy(true);
    const ok = await ensureProfile(true);
    setBusy(false);
    if (ok) onDone?.();
  }

  const passwordField = (id: string, label: string, value: string, set: (v: string) => void) => (
    <>
      <label htmlFor={id} className={labelCls}>{label}</label>
      <div className="relative">
        <input id={id} type={showPassword ? "text" : "password"} autoComplete="new-password"
          value={value} onChange={(e) => set(e.target.value)} className={`${inputCls} pr-11`} />
        <button type="button" aria-label={showPassword ? t.hidePassword : t.showPassword}
          onClick={() => setShowPassword((v) => !v)}
          className="hd-tap absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full text-ink/65 hover:bg-black/5">
          {showPassword ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
        </button>
      </div>
    </>
  );

  const phoneField = (id: string) => (
    <>
      <label htmlFor={id} className={labelCls}>{t.mobileNumber}</label>
      <div className="mt-1 flex items-stretch gap-2">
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
      <div className="py-1 text-center">
        <span aria-hidden className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-appbg">
          <UserRound size={22} />
        </span>
        <h3 className="mt-2.5 text-lg font-extrabold tracking-tight">{t.accountExistsTitle}</h3>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink/65">{t.accountExistsText}</p>
        <Link href="/host" className="hd-tap mt-4 flex w-full items-center justify-center rounded-full bg-coal py-3 font-bold text-white hover:bg-black">
          {t.goToLogin}
        </Link>
        <Link href="/host?forgot=1" className="hd-tap mt-2 flex w-full items-center justify-center rounded-full bg-ink/5 py-2.5 text-sm font-bold text-ink/75">
          {t.forgotPasswordShort}
        </Link>
      </div>
    );
  }

  if (step === "confirmEmail") {
    return (
      <div className="py-1">
        <div className="text-center">
          <span aria-hidden className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-leaf-700">
            <MailCheck size={22} />
          </span>
          <h3 className="mt-2.5 text-lg font-extrabold tracking-tight">{t.checkInboxTitle}</h3>
          <p className="mx-auto mt-1 max-w-sm text-sm text-ink/65">{t.checkInboxText}</p>
          <p className="mt-1.5 break-all text-sm font-bold">{email.trim().toLowerCase()}</p>
          <p className="mx-auto mt-2 max-w-sm rounded-2xl bg-appbg px-3 py-2 text-xs font-semibold text-ink/60">
            {t.confirmationNotWhatsapp}
          </p>
        </div>
        {error && <Banner key={error} className="mt-2.5 !rounded-2xl !p-3">{error}</Banner>}
        {notice && !error && <Banner tone="success" className="mt-2.5 !rounded-2xl !p-3">{notice}</Banner>}
        <div className="mt-3 rounded-2xl bg-appbg px-3.5 py-2.5 text-sm">
          <p className="font-bold">{t.mailNotComing}</p>
          <p className="mt-0.5 text-ink/65">{t.mailNotComingTips}</p>
        </div>
        <button type="button" disabled={busy || resendIn > 0} onClick={resendConfirmation}
          className="hd-tap mt-3 w-full rounded-full bg-coal py-3 font-bold text-white disabled:opacity-40">
          {resendIn > 0 ? fmt(t.resendConfirmationIn, { sec: resendIn }) : t.resendConfirmation}
        </button>
        <p className="mt-2.5 text-center text-sm text-ink/65">{t.confirmThenLogin}</p>
        <div className="mt-2 flex items-center justify-center gap-4 text-sm font-semibold">
          <button type="button" onClick={() => { setStep("details"); setNotice(""); setError(""); }}
            className="text-ink/70 underline">{t.changeEmail}</button>
          <Link href="/host" className="text-ink/70 underline">{t.goToLogin}</Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      {error && <Banner key={error} className="!rounded-2xl !p-3">{error}</Banner>}
      {notice && !error && <Banner tone="success" className="!rounded-2xl !p-3">{notice}</Banner>}
      {step === "details" && (
        <form onSubmit={submit} noValidate>
          <label htmlFor="host-name" className="block text-sm font-semibold">{t.fullName}</label>
          <input id="host-name" type="text" autoComplete="name" value={name}
            onChange={(e) => setName(e.target.value)} className={inputCls} />
          <label htmlFor="host-email" className={labelCls}>{t.email}</label>
          <input id="host-email" type="email" autoComplete="email" value={email}
            onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          {phoneField("host-phone")}
          {passwordField("host-password", t.createPassword, password, setPassword)}
          <p className="mt-1 text-xs text-ink/65">{t.passwordHint}</p>
          {passwordField("host-confirm", t.confirmPasswordLabel, confirm, setConfirm)}
          <PillButton loading={busy} className="mt-4">{t.signUp}</PillButton>
          <p className="mt-2 text-center text-xs text-ink/65">{t.signupEmailNote}</p>
        </form>
      )}
      {step === "profile" && (
        <form onSubmit={completeProfile} noValidate>
          <h3 className="font-extrabold tracking-tight">{t.finishProfile}</h3>
          <p className="text-sm text-ink/65">{t.finishProfileSub}</p>
          <label htmlFor="host-name2" className={labelCls}>{t.fullName}</label>
          <input id="host-name2" type="text" autoComplete="name" value={name}
            onChange={(e) => setName(e.target.value)} className={inputCls} />
          {phoneField("host-phone2")}
          <PillButton loading={busy} className="mt-4">{t.completeSignup}</PillButton>
        </form>
      )}
    </div>
  );
}
