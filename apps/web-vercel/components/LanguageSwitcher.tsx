"use client";
import { LANGS, type Lang } from "@/lib/i18n";
export default function LanguageSwitcher({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  return (
    <div role="group" aria-label="Language" className="flex shrink-0 rounded-full bg-white p-1 shadow-soft">
      {LANGS.map((l) => (
        <button key={l.code} type="button" aria-pressed={lang === l.code} onClick={() => setLang(l.code)}
          className={`rounded-full px-3 py-1.5 text-[13px] font-semibold transition ${lang === l.code ? "bg-coal text-white" : "text-ink/60"}`}>
          {l.label}
        </button>
      ))}
    </div>
  );
}
