"use client";
import { useEffect } from "react";

// Supabase password-recovery emails land on the Site URL with
// #access_token=...&type=recovery in the hash. Send those visitors to the
// reset page, preserving the hash so the Supabase client can pick up the session.
export default function RecoveryRedirect() {
  useEffect(() => {
    if (window.location.hash.includes("type=recovery") && !window.location.pathname.startsWith("/host/reset")) {
      window.location.replace("/host/reset" + window.location.hash);
    }
  }, []);
  return null;
}
