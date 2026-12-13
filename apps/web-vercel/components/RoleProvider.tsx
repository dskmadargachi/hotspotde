"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getSupabase } from "@/lib/supabase";
import {
  GUEST_PHONE_KEY, GUEST_SESSION_KEY, isGuestSessionValid, roleForEmail,
  type GuestSession, type Role,
} from "@/lib/roles";

type RoleContextValue = {
  /** null while the session check is still resolving — render neutral
   *  placeholders, never another role's UI, until this settles. */
  role: Role | null;
  email: string | null;
  guestPhone: string | null;
  /** Verified guest login (phone + token), persisted across tabs/refresh
   *  until explicit logout or real token expiry. */
  guestSession: GuestSession | null;
  setGuestSession: (session: GuestSession | null) => void;
  setGuestPhone: (phone: string | null) => void;
};

const RoleContext = createContext<RoleContextValue>({
  role: null, email: null, guestPhone: null, guestSession: null,
  setGuestSession: () => {}, setGuestPhone: () => {},
});

function loadGuestSession(): GuestSession | null {
  try {
    const raw = window.localStorage.getItem(GUEST_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GuestSession;
      if (isGuestSessionValid(parsed)) return parsed;
      window.localStorage.removeItem(GUEST_SESSION_KEY);
      return null;
    }
    // Legacy: only a phone was stored (pre-session builds). That alone is
    // not a verified login, so don't resurrect it as one.
    return null;
  } catch { return null; }
}

export function RoleProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [guestSession, setGuestSessionState] = useState<GuestSession | null>(null);
  // Phone stored by older builds (no token): shown as the account number
  // and prefilled at login, but OTP is needed once to mint a session.
  const [legacyPhone, setLegacyPhone] = useState<string | null>(null);

  useEffect(() => {
    const session = loadGuestSession();
    setGuestSessionState(session);
    if (!session) {
      try { setLegacyPhone(window.localStorage.getItem(GUEST_PHONE_KEY)); } catch { /* private mode */ }
    }
    const supabase = getSupabase();
    if (!supabase) { setRole("guest"); return; }
    const apply = (sessionEmail: string | null | undefined) => {
      setEmail(sessionEmail ?? null);
      setRole(roleForEmail(sessionEmail));
    };
    supabase.auth.getSession().then(({ data }) => apply(data.session?.user.email));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => apply(session?.user.email));
    return () => sub.subscription.unsubscribe();
  }, []);

  const setGuestSession = useCallback((session: GuestSession | null) => {
    setGuestSessionState(session);
    setLegacyPhone(session?.phone ?? null);
    try {
      if (session) {
        window.localStorage.setItem(GUEST_SESSION_KEY, JSON.stringify(session));
        window.localStorage.setItem(GUEST_PHONE_KEY, session.phone);
      } else {
        window.localStorage.removeItem(GUEST_SESSION_KEY);
        window.localStorage.removeItem(GUEST_PHONE_KEY);
      }
    } catch { /* best-effort */ }
  }, []);

  /** Back-compat: clearing the phone (logout / change number) also ends
   *  the guest session. Setting a phone alone never creates a login. */
  const setGuestPhone = useCallback((phone: string | null) => {
    if (!phone) setGuestSession(null);
  }, [setGuestSession]);

  const value = useMemo<RoleContextValue>(
    () => ({
      role, email,
      guestPhone: guestSession?.phone ?? legacyPhone,
      guestSession, setGuestSession, setGuestPhone,
    }),
    [role, email, guestSession, legacyPhone, setGuestSession, setGuestPhone],
  );
  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole(): RoleContextValue {
  return useContext(RoleContext);
}
