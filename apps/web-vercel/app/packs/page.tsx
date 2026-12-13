"use client";
import { Package } from "lucide-react";
import RoleGate from "@/components/RoleGate";
import PackTiles from "@/components/PackTiles";
import { useLang } from "@/components/LanguageProvider";
import { Reveal } from "@/components/motion";

export default function PacksPage() {
  const { t } = useLang();
  return (
    <div className="hd-fade-up space-y-3">
      <div className="px-1 pt-1">
        <h1 className="flex items-center gap-2 text-[26px] font-extrabold leading-tight tracking-tight"><Package size={24} aria-hidden />{t.navPacks}</h1>
        <p className="mt-0.5 text-[13px] text-ink/65">{t.heroPacksSub}</p>
      </div>
      <RoleGate>
        <p className="px-1 text-[13px] font-medium text-ink/60">{t.tapPack}</p>
        <Reveal>
          {/* Tap a square tile → login/checkout with that pack, straight to payment */}
          <PackTiles hrefFor={(id) => `/login?pack=${id}&checkout=1`} />
        </Reveal>
        <p className="px-1 text-[11px] leading-snug text-ink/65">{t.packsNote}</p>
      </RoleGate>
    </div>
  );
}
