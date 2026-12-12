"use client";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import { CheckCircle2 } from "lucide-react";
import { Card, Eyebrow, PillButton, PillLink } from "@/components/ui";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setEmail(session?.user.email ?? null));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    if (password.length < 8) { setError("Password kompokkhe 8 character hote hobe."); return; }
    if (password !== confirm) { setError("Duto password milche na."); return; }
    const supabase = getSupabase();
    if (!supabase) { setError("Supabase configure kora nei."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(error.message); else setDone(true);
  }

  const inputCls = "mt-1.5 w-full rounded-2xl bg-appbg px-4 py-3.5 outline-none ring-accent/40 focus:ring-2";
  return (
    <div className="space-y-5">
      <div className="pt-2">
        <Eyebrow>Host account</Eyebrow>
        <h1 className="mt-1 text-[30px] font-bold leading-tight tracking-tight">Notun password bosao</h1>
      </div>
      {done ? (
        <Card>
          <CheckCircle2 aria-hidden size={48} className="text-leaf-600" strokeWidth={1.8} />
          <p className="mt-3 font-bold">Password bodle geche</p>
          <PillLink href="/host" className="mt-4">Host Dashboard-e jao</PillLink>
        </Card>
      ) : (
        <Card>
          <form onSubmit={submit}>
            <p className="text-sm leading-relaxed text-ink/55">{email ? `${email} account-er jonno notun password dao.` : "Email-er reset link theke ele ekhane notun password bosate parbe."}</p>
            {error && <p role="alert" className="mt-3 rounded-2xl bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p>}
            <label htmlFor="new-password" className="mt-5 block text-sm font-semibold">Notun password</label>
            <input id="new-password" type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
            <label htmlFor="confirm-password" className="mt-4 block text-sm font-semibold">Abar password</label>
            <input id="confirm-password" type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputCls} />
            <PillButton disabled={busy} className="mt-5">{busy ? "Save hocche…" : "Password save koro"}</PillButton>
          </form>
        </Card>
      )}
    </div>
  );
}
