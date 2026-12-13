"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getSupabase } from "@/lib/supabase";
import {
  GUEST_PHONE_KEY, GUEST_SESSION_KEY, HOST_SESSION_KEY,
  isGuestSessionValid, isHostSessionValid, roleForEmail,
  type GuestSession, type HostSession, type Role,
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
  /** Mobile-OTP host login (email hosts use the Supabase session). */
  hostSession: HostSession | null;
  setHostSession: (session: HostSession | null) => void;
  setGuestSession: (session: GuestSession | null) => void;
  setGuestPhone: (phone: string | null) => void;
};

const RoleContext = createContext<RoleContextValue>({
  role: null, email: null, guestPhone: null, guestSession: null,
  hostSession: null, setHostSession: () => {},
  setGuestSession: () => {}, setGuestPhone: () => {},
});

function loadHostSession(): HostSession | null {
  try {
    const raw = window.localStorage.getItem(HOST_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HostSession;
    if (isHostSessionValid(parsed)) return parsed;
    window.localStorage.removeItem(HOST_SESSION_KEY);
    return null;
  } catch { return null; }
}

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
  const [hostSession, setHostSessionState] = useState<HostSession | null>(null);
  const [supabaseEmail, setSupabaseEmail] = useState<string | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  // Phone stored by older builds (no token): shown as the account number
  // and prefilled at login, but OTP is needed once to mint a session.
  const [legacyPhone, setLegacyPhone] = useState<string | null>(null);

  useEffect(() => {
    const session = loadGuestSession();
    setGuestSessionState(session);
    setHostSessionState(loadHostSession());
    if (!session) {
      try { setLegacyPhone(window.localStorage.getItem(GUEST_PHONE_KEY)); } catch { /* private mode */ }
    }
    const supabase = getSupabase();
    if (!supabase) { setAuthResolved(true); return; }
    const apply = (sessionEmail: string | null | undefined) => {
      setSupabaseEmail(sessionEmail ?? null);
      setAuthResolved(true);
    };
    supabase.auth.getSession().then(({ data }) => apply(data.session?.user.email));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => apply(session?.user.email));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Single role: Supabase admin/host wins, then mobile-OTP host, else guest.
  useEffect(() => {
    if (!authResolved) { setRole(null); return; }
    if (supabaseEmail) { setEmail(supabaseEmail); setRole(roleForEmail(supabaseEmail)); }
    else if (hostSession) { setEmail(null); setRole("host"); }
    else { setEmail(null); setRole("guest"); }
  }, [authResolved, supabaseEmail, hostSession]);

  const setHostSession = useCallback((session: HostSession | null) => {
    setHostSessionState(session);
    try {
      if (session) window.localStorage.setItem(HOST_SESSION_KEY, JSON.stringify(session));
      else window.localStorage.removeItem(HOST_SESSION_KEY);
    } catch { /* best-effort */ }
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
      guestSession, hostSession, setHostSession, setGuestSession, setGuestPhone,
    }),
    [role, email, guestSession, hostSession, legacyPhone, setHostSession, setGuestSession, setGuestPhone],
  );
  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole(): RoleContextValue {
  return useContext(RoleContext);
}
