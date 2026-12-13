"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Settings as SettingsIcon, ShieldCheck, Store, UserRound } from "lucide-react";
import { Card, DemoBadge, PageHead, PillLink } from "@/components/ui";
import { DEMO_GUEST as D } from "@/lib/demo";
import { useLang } from "@/components/LanguageProvider";
import { useRole } from "@/components/RoleProvider";
import { getSupabase } from "@/lib/supabase";
import { Reveal, Skeleton, Spinner } from "@/components/motion";

/** Settings reflects the single current role: host/admin see their real
 *  account and their own area; guests see the guest account. No mixing. */
export default function SettingsPage() {
  const { t } = useLang();
  const { role, email, guestPhone, setGuestPhone } = useRole();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  async function logOut() {
    setSigningOut(true);
    try { await getSupabase()?.auth.signOut(); } catch { /* still leave */ }
    setGuestPhone(null);
    router.push("/");
  }
  const isStaff = role === "host" || role === "admin";
  const roleLabel = role === "admin" ? t.roleAdmin : role === "host" ? t.roleHost : t.roleGuest;
  const maskedGuest = guestPhone ? `+91 ${guestPhone.slice(0, 2)}•••••${guestPhone.slice(-3)}` : D.phoneMasked;
  return (
    <div className="hd-fade-up space-y-5">
      <PageHead eyebrow="Hotspot De" title={t.navSettings} subtitle={t.heroSettingsSub} icon={SettingsIcon}
        right={role === "guest" && !guestPhone ? <DemoBadge label={t.demoWord} /> : undefined} />

      {role === null ? (
        <div className="space-y-3" aria-busy="true" aria-label={t.loading}>
          <Skeleton className="h-36" /><Skeleton className="h-36" />
        </div>
      ) : (
        <>
          <Reveal><Card>
            <h2 className="flex items-center gap-2 font-bold"><UserRound size={18} aria-hidden /> {t.account}</h2>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-ink/55">{t.mode}</dt>
                <dd className="font-semibold">{roleLabel}</dd>
              </div>
              {isStaff ? (
                <div className="flex justify-between gap-3">
                  <dt className="shrink-0 text-ink/55">{t.email}</dt>
                  <dd className="truncate font-semibold">{email}</dd>
                </div>
              ) : (
                <>
                  <div className="flex justify-between"><dt className="text-ink/55">{t.phone}</dt><dd className="font-semibold">{maskedGuest}</dd></div>
                  {guestPhone && <div className="flex justify-between"><dt className="text-ink/55">{t.memberSince}</dt><dd className="font-semibold">{t.memberSinceValue}</dd></div>}
                </>
              )}
            </dl>
            {!isStaff && !guestPhone && <p className="mt-3 text-xs text-ink/50">{t.demoAccountNote}</p>}
          </Card></Reveal>

          <Reveal delay={60}><Card>
            <h2 className="flex items-center gap-2 font-bold">
              {role === "admin" ? <ShieldCheck size={18} aria-hidden /> : <Store size={18} aria-hidden />} {t.mode}
            </h2>
            <p className="mt-1.5 text-sm text-ink/60">
              {role === "admin" ? t.modeAdminText : role === "host" ? t.modeHostText : t.modeText}
            </p>
            <PillLink href={role === "admin" ? "/admin" : "/host"} className="mt-4">
              {role === "admin" ? t.goAdminPanel : role === "host" ? t.goDashboard : t.switchHostMode}
            </PillLink>
          </Card></Reveal>

          <Reveal delay={60}><Card>
            <h2 className="flex items-center gap-2 font-bold"><ShieldCheck size={18} aria-hidden /> {t.privacy}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink/60">{t.privacyText}</p>
          </Card></Reveal>

          {(isStaff || guestPhone) && <button type="button" onClick={logOut} disabled={signingOut} aria-busy={signingOut}
            className="group hd-tap flex w-full items-center justify-center gap-2 rounded-full bg-white py-3.5 text-sm font-semibold text-red-600 shadow-soft disabled:opacity-50">
            {signingOut ? <Spinner /> : <LogOut size={16} aria-hidden className="transition-transform group-hover:translate-x-0.5" />} {t.logOut}
          </button>}
        </>
      )}
    </div>
  );
}
