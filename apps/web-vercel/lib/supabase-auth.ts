/** Server-side Supabase Auth REST calls (anon key). Used to verify an
 *  email-account host's password behind the scenes when they log in with
 *  mobile number + password, without exposing their email to the client. */
const base = () => process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const anon = () => process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export type SupabaseSignIn =
  | { ok: true; accessToken: string; refreshToken: string; userId: string; email: string }
  | { ok: false; code: "invalid_credentials" | "email_not_confirmed" | "rate_limited" | "unavailable" };

export async function supabaseSignInPassword(email: string, password: string): Promise<SupabaseSignIn> {
  const url = base(), key = anon();
  if (!url || !key) return { ok: false, code: "unavailable" };
  try {
    const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: "POST", signal: AbortSignal.timeout(10000),
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => ({})) as Record<string, any>;
    if (!res.ok) {
      const msg = String(data.error_description || data.msg || data.error || "").toLowerCase();
      if (msg.includes("not confirmed")) return { ok: false, code: "email_not_confirmed" };
      if (res.status === 429 || msg.includes("rate")) return { ok: false, code: "rate_limited" };
      return { ok: false, code: "invalid_credentials" };
    }
    return {
      ok: true,
      accessToken: String(data.access_token), refreshToken: String(data.refresh_token),
      userId: String(data.user?.id ?? ""), email: String(data.user?.email ?? email),
    };
  } catch { return { ok: false, code: "unavailable" }; }
}

export async function supabaseRecover(email: string, redirectTo: string): Promise<boolean> {
  const url = base(), key = anon();
  if (!url || !key) return false;
  try {
    const res = await fetch(`${url}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
      method: "POST", signal: AbortSignal.timeout(10000),
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    return res.ok;
  } catch { return false; }
}
