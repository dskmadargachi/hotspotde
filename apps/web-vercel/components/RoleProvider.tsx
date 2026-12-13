"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getSupabase } from "@/lib/supabase";
import { GUEST_PHONE_KEY, roleForEmail, type Role } from "@/lib/roles";

type RoleContextValue = {
  /** null while the session check is still resolving — render neutral
   *  placeholders, never another role's UI, until this settles. */
  role: Role | null;
  email: string | null;
  guestPhone: string | null;
  setGuestPhone: (phone: string | null) => void;
};

const RoleContext = createContext<RoleContextValue>({
  role: null, email: null, guestPhone: null, setGuestPhone: () => {},
});

export function RoleProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [guestPhone, setGuestPhoneState] = useState<string | null>(null);

  useEffect(() => {
    try { setGuestPhoneState(window.localStorage.getItem(GUEST_PHONE_KEY)); } catch { /* private mode */ }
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

  const setGuestPhone = useCallback((phone: string | null) => {
    setGuestPhoneState(phone);
    try {
      if (phone) window.localStorage.setItem(GUEST_PHONE_KEY, phone);
      else window.localStorage.removeItem(GUEST_PHONE_KEY);
    } catch { /* best-effort */ }
  }, []);

  const value = useMemo<RoleContextValue>(
    () => ({ role, email, guestPhone, setGuestPhone }),
    [role, email, guestPhone, setGuestPhone],
  );
  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole(): RoleContextValue {
  return useContext(RoleContext);
}
