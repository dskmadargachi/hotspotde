"use client";
import { Package } from "lucide-react";
import { Card, PageHead } from "@/components/ui";
import RoleGate from "@/components/RoleGate";
import PackTiles from "@/components/PackTiles";
import { useLang } from "@/components/LanguageProvider";
import { Reveal } from "@/components/motion";

export default function PacksPage() {
  const { t } = useLang();
  return (
    <div className="hd-fade-up space-y-4">
      <PageHead eyebrow="Hotspot De" title={t.navPacks} subtitle={t.heroPacksSub} icon={Package} />
      <RoleGate>
        <Card className="!p-4">
          <p className="text-sm font-semibold leading-relaxed">{t.packsSteps}</p>
          <p className="mt-1 text-sm text-ink/55">{t.tapPack}</p>
        </Card>
        <Reveal>
          {/* Tap a square tile → login/checkout with that pack, straight to payment */}
          <PackTiles hrefFor={(id) => `/login?pack=${id}&checkout=1`} />
        </Reveal>
        <p className="px-1 text-xs leading-relaxed text-ink/50">{t.packsNote}</p>
      </RoleGate>
    </div>
  );
}
