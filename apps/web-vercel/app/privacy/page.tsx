"use client";
import { ShieldCheck } from "lucide-react";
import { Card, PageHead, PillLink } from "@/components/ui";
import { useLang } from "@/components/LanguageProvider";

export default function PrivacyPage() {
  const { t } = useLang();
  const items = [
    { title: t.privCollectT, text: t.privCollectX },
    { title: t.privNotT, text: t.privNotX },
    { title: t.privWhyT, text: t.privWhyX },
    { title: t.privKeepT, text: t.privKeepX },
    { title: t.privIsoT, text: t.privIsoX },
  ];
  return (
    <div className="hd-fade-up space-y-4">
      <PageHead eyebrow="Hotspot De" title={t.privacyTitle} subtitle={t.privacyIntro} icon={ShieldCheck} />
      {items.map((i) => (
        <Card key={i.title} className="!p-4">
          <h2 className="font-bold">{i.title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-ink/60">{i.text}</p>
        </Card>
      ))}
      <PillLink href="/terms" light>{t.termsTitle}</PillLink>
    </div>
  );
}
