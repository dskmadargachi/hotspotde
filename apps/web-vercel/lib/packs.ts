// Data-based packs (not time-based), 30 Mbps on every pack.
// Validity: 1-3 GB use within 24 hours, 10 GB within 7 days,
// free trial strictly 10 minutes. Mirror of worker PACKS.
export const PACKS = [
  { id: "trial10", priceInr: 0, dataGb: null, validityMinutes: 10, labelKey: "free" as const, forWhoKey: "packForWhoFree" as const, badge: null },
  { id: "gb1", priceInr: 5, dataGb: 1, validityMinutes: 24 * 60, labelKey: "gb1" as const, forWhoKey: "packForWhoGb1" as const, badge: null },
  { id: "gb2", priceInr: 10, dataGb: 2, validityMinutes: 24 * 60, labelKey: "gb2" as const, forWhoKey: "packForWhoGb2" as const, badge: "popular" },
  { id: "gb3", priceInr: 15, dataGb: 3, validityMinutes: 24 * 60, labelKey: "gb3" as const, forWhoKey: "packForWhoGb3" as const, badge: null },
  { id: "gb10", priceInr: 45, dataGb: 10, validityMinutes: 7 * 24 * 60, labelKey: "gb10" as const, forWhoKey: "packForWhoGb10" as const, badge: "bestValue" },
] as const;
export type PackId = (typeof PACKS)[number]["id"];
export const PACK_SPEED_MBPS = 30;
