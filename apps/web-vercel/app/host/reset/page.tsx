"use client";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase";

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

  return (
    <div className="pt-4">
      <h1 className="text-2xl font-bold">Notun password bosao</h1>
      {done ? (
        <div className="mt-4 max-w-md rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5">
          <p className="font-semibold text-leaf-700">Password bodle geche ✓</p>
          <a href="/host" className="mt-3 inline-block rounded-xl bg-leaf-600 px-5 py-2.5 font-semibold text-white">Host Dashboard-e jao</a>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-4 max-w-md rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5">
          <p className="text-sm text-ink/60">{email ? `${email} account-er jonno notun password dao.` : "Email-er reset link theke ele ekhane notun password bosate parbe."}</p>
          {error && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
          <label htmlFor="new-password" className="mt-3 block text-sm font-medium">Notun password</label>
          <input id="new-password" type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-xl border border-leaf-100 px-3 py-2.5" />
          <label htmlFor="confirm-password" className="mt-3 block text-sm font-medium">Abar password</label>
          <input id="confirm-password" type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="mt-1 w-full rounded-xl border border-leaf-100 px-3 py-2.5" />
          <button disabled={busy} className="mt-4 w-full rounded-xl bg-leaf-600 px-5 py-3 font-semibold text-white disabled:opacity-60">{busy ? "Save hocche…" : "Password save koro"}</button>
        </form>
      )}
    </div>
  );
}
