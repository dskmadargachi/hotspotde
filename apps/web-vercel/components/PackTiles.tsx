"use client";
import Link from "next/link";
import { Check } from "lucide-react";
import { useLang } from "@/components/LanguageProvider";
import { PACK_SPEED_MBPS, type PackId } from "@/lib/packs";
import { useLivePacks } from "@/components/useLivePacks";

/**
 * All 5 packs as compact square tiles, 3 columns on mobile, so the
 * whole choice fits on one screen. Tapping a tile is the action:
 * onSelect (login flow → straight to payment for that pack) or a
 * link (packs page → login/checkout with the pack preselected).
 */
export default function PackTiles({
  selectedId,
  onSelect,
  hrefFor,
  busyId,
}: {
  selectedId?: PackId;
  onSelect?: (id: PackId) => void;
  hrefFor?: (id: PackId) => string;
  busyId?: PackId | null;
}) {
  const { t } = useLang();
  const packs = useLivePacks();
  return (
    <div className="grid grid-cols-3 gap-2" role={onSelect ? "radiogroup" : undefined} aria-label={t.choosePack}>
      {packs.map((p) => {
        const selected = selectedId === p.id;
        const validity = p.validityMinutes <= 60 ? t.trialValidity
          : p.validityMinutes >= 7 * 24 * 60 ? t.useWithin7d : t.useWithin24h;
        const badge = p.badge === "popular" ? t.mostPopular : p.badge === "bestValue" ? t.bestValue : null;
        const cls = `hd-tap relative flex aspect-square w-full flex-col justify-between rounded-2xl p-2.5 text-left transition-all duration-300 ${
          selected
            ? "bg-coal text-white shadow-card ring-2 ring-leaf-500/70"
            : "bg-appbg hover:bg-leaf-50"
        } ${busyId && busyId !== p.id ? "opacity-50" : ""}`;
        const inner = (
          <>
            <span className="flex items-start justify-between gap-1">
              {badge ? (
                <span className={`rounded-full px-1.5 py-px text-[9px] font-bold leading-tight ${selected ? "bg-leaf-500/25 text-leaf-300" : "bg-leaf-50 text-leaf-600"}`}>{badge}</span>
              ) : <span />}
              {selected && <Check size={13} strokeWidth={3} aria-hidden className="shrink-0 text-leaf-400" />}
            </span>
            <span>
              <span className="block text-[19px] font-extrabold leading-none tracking-tight">{t[p.labelKey]}</span>
              <span className={`mt-0.5 block text-[9.5px] font-medium leading-tight ${selected ? "text-white/60" : "text-ink/55"}`}>
                {PACK_SPEED_MBPS} Mbps · {validity}
              </span>
            </span>
            <span className="flex items-end justify-between gap-1">
              <span className="text-[18px] font-extrabold leading-none tracking-tight">₹{p.priceInr}</span>
              {p.id === "gb10" && p.priceInr < 50 && (
                <span className={`text-[10px] font-semibold line-through ${selected ? "text-white/45" : "text-ink/45"}`}>{t.wasPrice}</span>
              )}
            </span>
          </>
        );
        return hrefFor ? (
          <Link key={p.id} href={hrefFor(p.id)} className={cls} aria-label={`${t[p.labelKey]} · ₹${p.priceInr}`}>
            {inner}
          </Link>
        ) : (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={!!busyId}
            onClick={() => onSelect?.(p.id)}
            className={cls}
          >
            {inner}
          </button>
        );
      })}
      <div aria-hidden className="flex aspect-square w-full flex-col items-start justify-center gap-1 rounded-2xl bg-coal p-2.5 text-white">
        <span className="text-[15px] font-extrabold leading-tight">{PACK_SPEED_MBPS} Mbps</span>
        <span className="text-[9.5px] font-medium leading-tight text-white/60">UPI · GPay · PhonePe</span>
      </div>
    </div>
  );
}
