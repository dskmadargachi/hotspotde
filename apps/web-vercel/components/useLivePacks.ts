"use client";
import { useEffect, useState } from "react";
import { PACKS, type PackId } from "@/lib/packs";

export type LivePack = {
  id: PackId; priceInr: number; dataGb: number | null; validityMinutes: number;
  labelKey: (typeof PACKS)[number]["labelKey"];
  forWhoKey: (typeof PACKS)[number]["forWhoKey"];
  badge: (typeof PACKS)[number]["badge"];
};

/** Built-in packs merged with super-admin price edits from
 *  /api/platform/status, so tiles and checkout always show the
 *  price the admin set. Falls back to defaults offline. */
let statusPromise: Promise<any> | null = null;
function platformStatus() {
  if (!statusPromise) statusPromise = fetch("/api/platform/status", { signal: AbortSignal.timeout(8000) }).then((r) => r.json()).catch(() => null);
  return statusPromise;
}
export function useLivePacks(): LivePack[] {
  const [packs, setPacks] = useState<LivePack[]>(() =>
    PACKS.map((p) => ({ ...p })));
  useEffect(() => {
    let alive = true;
    platformStatus()
      .then((s) => {
        if (!alive || !Array.isArray(s?.packs)) return;
        setPacks(PACKS.map((p) => {
          const saved = s.packs.find((x: { id?: string }) => x?.id === p.id);
          if (!saved) return { ...p };
          return {
            ...p,
            priceInr: Number.isFinite(saved.priceInr) && saved.priceInr >= 0 ? saved.priceInr : p.priceInr,
            dataGb: saved.dataGb === null ? null
              : Number.isFinite(saved.dataGb) && saved.dataGb > 0 ? saved.dataGb : p.dataGb,
            validityMinutes: Number.isFinite(saved.validityMinutes) && saved.validityMinutes > 0
              ? saved.validityMinutes : p.validityMinutes,
          };
        }));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  return packs;
}
