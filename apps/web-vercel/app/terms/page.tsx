"use client";
import { ScrollText } from "lucide-react";
import { Card, PageHead, PillLink } from "@/components/ui";
import { useLang } from "@/components/LanguageProvider";

export default function TermsPage() {
  const { t } = useLang();
  const items = [
    { title: t.term1T, text: t.term1X },
    { title: t.term2T, text: t.term2X },
    { title: t.term3T, text: t.term3X },
    { title: t.term4T, text: t.term4X },
  ];
  return (
    <div className="hd-fade-up space-y-4">
      <PageHead eyebrow="Hotspot De" title={t.termsTitle} subtitle={t.termsIntro} icon={ScrollText} />
      {items.map((i) => (
        <Card key={i.title} className="!p-4">
          <h2 className="font-bold">{i.title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-ink/60">{i.text}</p>
        </Card>
      ))}
      <PillLink href="/privacy" light>{t.privacyTitle}</PillLink>
    </div>
  );
}
