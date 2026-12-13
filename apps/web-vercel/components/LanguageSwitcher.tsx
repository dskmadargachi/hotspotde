"use client";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
import { LANGS, type Lang } from "@/lib/i18n";
import { useLang } from "@/components/LanguageProvider";

// Short labels keep the minimized dropdown narrow in the one-line header.
const SHORT_LABEL: Record<Lang, string> = {
  en: "EN",
  bn: "বাংলা",
  hi: "हिन्दी",
};

// Props are optional and ignored for backwards compatibility with older call
// sites; the switcher reads/writes the shared language via useLang().
export default function LanguageSwitcher(_props?: {
  lang?: Lang;
  setLang?: (l: Lang) => void;
}) {
  const { lang, setLang, t } = useLang();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-label={t.language}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="hd-tap flex items-center gap-1 whitespace-nowrap rounded-full bg-white px-2.5 py-2 text-xs font-semibold text-ink shadow-soft"
      >
        <Globe size={14} aria-hidden className={`text-ink/60 transition-transform duration-500 ${open ? "rotate-180" : ""}`} />
        {SHORT_LABEL[lang]}
        <ChevronDown
          size={13}
          aria-hidden
          className={`text-ink/65 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div
          role="menu"
          aria-label={t.language}
          className="hd-slide-down absolute right-0 top-full z-50 mt-2 w-36 overflow-hidden rounded-2xl bg-white p-1 shadow-soft ring-1 ring-black/5"
        >
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              role="menuitemradio"
              aria-checked={lang === l.code}
              onClick={() => {
                setLang(l.code);
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] font-semibold transition ${
                lang === l.code ? "bg-coal text-white" : "text-ink/70 hover:bg-black/5"
              }`}
            >
              {l.label}
              {lang === l.code && <Check size={14} aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
