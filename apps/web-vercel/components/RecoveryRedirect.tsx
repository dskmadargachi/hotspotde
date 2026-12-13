"use client";
import { useEffect } from "react";

// Supabase password-recovery emails land on the Site URL with
// #access_token=...&type=recovery in the hash. Send those visitors to the
// reset page, preserving the hash so the Supabase client can pick up the session.
export default function RecoveryRedirect() {
  useEffect(() => {
    const hash = window.location.hash;
    const search = window.location.search;
    const isRecovery = hash.includes("type=recovery") || search.includes("type=recovery")
      || hash.includes("error_description") || search.includes("error_description");
    if (isRecovery && !window.location.pathname.startsWith("/host/reset")) {
      window.location.replace("/host/reset" + search + hash);
    }
  }, []);
  return null;
}
