"use client";
import { LANGS, type Lang } from "@/lib/i18n";
export default function LanguageSwitcher({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  return (
    <div role="group" aria-label="Language" className="flex rounded-full border border-leaf-100 bg-white p-1">
      {LANGS.map((l) => (
        <button key={l.code} type="button" aria-pressed={lang === l.code} onClick={() => setLang(l.code)}
          className={`rounded-full px-3 py-1.5 text-sm font-medium ${lang === l.code ? "bg-leaf-600 text-white" : "text-ink/70"}`}>
          {l.label}
        </button>
      ))}
    </div>
  );
}
