"use client";
import { LANGS, type Lang } from "@/lib/i18n";
import { useLang } from "@/components/LanguageProvider";

// Props are optional and ignored for backwards compatibility with older call
// sites; the switcher reads/writes the shared language via useLang().
export default function LanguageSwitcher(_props?: {
  lang?: Lang;
  setLang?: (l: Lang) => void;
}) {
  const { lang, setLang, t } = useLang();
  return (
    <div role="group" aria-label={t.language} className="flex shrink-0 rounded-full bg-white p-1 shadow-soft">
      {LANGS.map((l) => (
        <button key={l.code} type="button" aria-pressed={lang === l.code} onClick={() => setLang(l.code)}
          className={`whitespace-nowrap rounded-full px-2.5 py-1.5 text-[13px] font-semibold transition ${lang === l.code ? "bg-coal text-white" : "text-ink/60"}`}>
          {l.label}
        </button>
      ))}
    </div>
  );
}
