"use client";
import { Compass } from "lucide-react";
import { Card, PillLink } from "@/components/ui";
import { useLang } from "@/components/LanguageProvider";

export default function NotFound() {
  const { t } = useLang();
  return (
    <div className="pt-10">
      <Card className="text-center">
        <span aria-hidden className="hd-bob mx-auto grid h-14 w-14 place-items-center rounded-3xl bg-leaf-50 text-leaf-600">
          <Compass size={26} />
        </span>
        <h1 className="mt-4 text-xl font-extrabold tracking-tight">{t.notFoundTitle}</h1>
        <p className="mt-1.5 text-sm text-ink/55">{t.notFoundText}</p>
        <PillLink href="/" className="mt-5">{t.goHome}</PillLink>
      </Card>
    </div>
  );
}
