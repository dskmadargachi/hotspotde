"use client";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import { CheckCircle2, Mail } from "lucide-react";
import { Card, Eyebrow, PillButton, PillLink } from "@/components/ui";
import { useLang } from "@/components/LanguageProvider";
import { fmt } from "@/lib/i18n";

type Phase = "checking" | "ready" | "no-session" | "done";

/** Friendly text for Supabase auth errors — never show raw messages. */
function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("expired") || m.includes("invalid") && m.includes("link"))
    return "Reset link-ta expired ba invalid. Niche email diye notun link pathao.";
  if (m.includes("session"))
    return "Reset session pawa jacche na. Email-er link theke abar kholo, ba notun link pathao.";
  if (m.includes("password") && (m.includes("weak") || m.includes("short") || m.includes("least")))
    return "Password aro shokto dao — kompokkhe 8 character, number/letter mishiye.";
  if (m.includes("rate") || m.includes("too many"))
    return "Onekbar try hoyeche. Kichukkhon opekkha kore abar try koro.";
  if (m.includes("same") && m.includes("password"))
    return "Notun password purono-tar motoi hoyeche. Alada password dao.";
  return "Kichu ekta bhul hoyeche. Abar try koro.";
}

export default function ResetPasswordPage() {
  const { t } = useLang();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [resendEmail, setResendEmail] = useState("");
  const [phase, setPhase] = useState<Phase>("checking");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) { setPhase("no-session"); setError(t.supabaseNotConfiguredShort); return; }
    let cancelled = false;

    async function init() {
      // Supabase may land here with an error in the hash/query (expired link),
      // a PKCE ?code=, a ?token_hash=&type=recovery, or implicit #access_token=
      // tokens (picked up by detectSessionInUrl). Handle all of them.
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const query = new URLSearchParams(window.location.search);
      const linkError = hash.get("error_description") || query.get("error_description")
        || hash.get("error") || query.get("error");
      if (linkError) {
        if (!cancelled) { setError(friendlyAuthError(linkError)); setPhase("no-session"); }
        return;
      }
      try {
        const code = query.get("code");
        const tokenHash = query.get("token_hash");
        if (code) {
          const { error } = await supabase!.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (tokenHash) {
          const { error } = await supabase!.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
          if (error) throw error;
        }
      } catch (err) {
        if (!cancelled) {
          setError(friendlyAuthError(err instanceof Error ? err.message : ""));
          setPhase("no-session");
        }
        return;
      }
      // Give detectSessionInUrl a moment to store implicit-flow tokens.
      for (let i = 0; i < 10 && !cancelled; i++) {
        const { data } = await supabase!.auth.getSession();
        if (data.session) {
          setEmail(data.session.user.email ?? null);
          setPhase("ready");
          return;
        }
        await new Promise((r) => setTimeout(r, 300));
      }
      if (!cancelled) setPhase("no-session");
    }
    init();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session) { setEmail(session.user.email ?? null); setPhase((p) => (p === "done" ? p : "ready")); }
    });
    return () => { cancelled = true; sub.subscription.unsubscribe(); };
  }, []);

  async function resend(e: React.FormEvent) {
    e.preventDefault(); setError(""); setNotice("");
    const supabase = getSupabase();
    if (!supabase) { setError(t.supabaseNotConfiguredShort); return; }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(resendEmail.trim(), {
      redirectTo: `${window.location.origin}/host/reset`,
    });
    setBusy(false);
    if (error) setError(friendlyAuthError(error.message));
    else setNotice("Reset link email-e pathiye diyechi. Inbox (spam folder-o) check kore link-ta kholo.");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (password.length < 8) { setError(t.passwordTooShort); return; }
    if (password !== confirm) { setError(t.passwordsDontMatch); return; }
    const supabase = getSupabase();
    if (!supabase) { setError(t.supabaseNotConfiguredShort); return; }
    setBusy(true);
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      setBusy(false); setPhase("no-session");
      setError("Reset session pawa jacche na. Email-er link theke abar kholo, ba notun link pathao.");
      return;
    }
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(friendlyAuthError(error.message)); else setPhase("done");
  }

  const inputCls = "mt-1.5 w-full rounded-2xl bg-appbg px-4 py-3.5 outline-none ring-accent/40 focus:ring-2";
  return (
    <div className="space-y-5">
      <div className="pt-2">
        <Eyebrow>{t.hostAccount}</Eyebrow>
        <h1 className="mt-1 text-[30px] font-bold leading-tight tracking-tight">{t.setNewPassword}</h1>
      </div>
      {phase === "done" ? (
        <Card>
          <CheckCircle2 aria-hidden size={48} className="text-leaf-600" strokeWidth={1.8} />
          <p className="mt-3 font-bold">{t.passwordChanged}</p>
          <PillLink href="/host" className="mt-4">{t.goHostDashboard}</PillLink>
        </Card>
      ) : phase === "checking" ? (
        <Card><p className="text-sm text-ink/55">Reset link check hocche…</p></Card>
      ) : phase === "no-session" ? (
        <Card>
          <form onSubmit={resend}>
            <p className="text-sm leading-relaxed text-ink/55">
              Ei page-ta email-er reset link theke khullei password bosano jay.
              Link na thakle ba expired hole, email dao — notun link pathiye dichhi.
            </p>
            {error && <p role="alert" className="mt-3 rounded-2xl bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p>}
            {notice && <p aria-live="polite" className="mt-3 rounded-2xl bg-leaf-50 p-3 text-sm font-medium text-leaf-700">{notice}</p>}
            <label htmlFor="resend-email" className="mt-5 block text-sm font-semibold">{t.email}</label>
            <input id="resend-email" type="email" required autoComplete="email" value={resendEmail}
              onChange={(e) => setResendEmail(e.target.value)} className={inputCls} />
            <PillButton disabled={busy} className="mt-5">
              <Mail size={16} aria-hidden /> {busy ? "Pathano hocche…" : "Reset link pathao"}
            </PillButton>
          </form>
        </Card>
      ) : (
        <Card>
          <form onSubmit={submit}>
            <p className="text-sm leading-relaxed text-ink/55">{email ? fmt(t.resetForEmail, { email }) : t.resetFromLink}</p>
            {error && <p role="alert" className="mt-3 rounded-2xl bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p>}
            <label htmlFor="new-password" className="mt-5 block text-sm font-semibold">{t.newPassword}</label>
            <input id="new-password" type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
            <label htmlFor="confirm-password" className="mt-4 block text-sm font-semibold">{t.confirmPassword}</label>
            <input id="confirm-password" type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputCls} />
            <PillButton disabled={busy} className="mt-5">{busy ? t.saving : t.savePassword}</PillButton>
          </form>
        </Card>
      )}
    </div>
  );
}
