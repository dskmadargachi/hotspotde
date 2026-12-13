export const PACKS = [
  { id: "free15", priceInr: 0, durationMinutes: 15, labelKey: "free" as const, subKey: "minutes" as const },
  { id: "hour5", priceInr: 5, durationMinutes: 60, labelKey: "hour" as const, subKey: null },
  { id: "day10", priceInr: 10, durationMinutes: 1440, labelKey: "day" as const, subKey: null },
] as const;
export type PackId = (typeof PACKS)[number]["id"];
