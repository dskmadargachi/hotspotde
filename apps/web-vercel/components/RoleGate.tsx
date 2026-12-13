"use client";
import type { ReactNode } from "react";
import { ShieldCheck, Store } from "lucide-react";
import { Card, PillLink } from "@/components/ui";
import { Skeleton } from "@/components/motion";
import { useLang } from "@/components/LanguageProvider";
import { useRole } from "@/components/RoleProvider";
import { fmt } from "@/lib/i18n";

/** Guest-only pages: a signed-in host/admin sees a single clear notice
 *  pointing at their own area instead of guest options. While the role is
 *  still resolving, show skeletons so the wrong role's UI never flashes. */
export default function RoleGate({ children }: { children: ReactNode }) {
  const { t } = useLang();
  const { role } = useRole();
  if (role === null) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label={t.loading}>
        <Skeleton className="h-36" /><Skeleton className="h-44" />
      </div>
    );
  }
  if (role === "guest") return <>{children}</>;
  const isAdmin = role === "admin";
  const Icon = isAdmin ? ShieldCheck : Store;
  return (
    <Card className="hd-pop text-center">
      <span aria-hidden className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-leaf-50 text-leaf-600">
        <Icon size={22} className="hd-bob" />
      </span>
      <p className="mx-auto mt-3 max-w-[36ch] text-sm leading-relaxed text-ink/65">
        {fmt(t.signedInAsRole, { role: isAdmin ? t.roleAdmin : t.roleHost })}
      </p>
      <PillLink href={isAdmin ? "/admin" : "/host"} className="mt-4">
        {isAdmin ? t.goAdminPanel : t.goDashboard}
      </PillLink>
    </Card>
  );
}
