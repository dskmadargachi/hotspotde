// Clearly-labelled demo figures for guest pages that have no backend yet.
// Replace with live API data when guest accounts/usage endpoints exist.
export const DEMO_GUEST = {
  phoneMasked: "+91 98•••••210",
  memberSince: "Dec 2026",
  currentPack: { name: "Demo 1 Day", timeLeft: "19 h", ringPct: 72, dataUsed: "1.1 GB", dataTotal: "3.0 GB", dataPct: 37, speed: "5 Mbps", location: "Demo Host Shop", ends: "Tomorrow, 8:39 pm" },
  last30: { sessions: "26", data: "5.0 GB", minutes: "1,430", spent: "₹150" },
  usage14d: [42, 28, 55, 18, 64, 30, 48, 22, 58, 35, 66, 26, 60, 52],
  usageTotal: "4.3 GB",
  recentPacks: [
    { name: "Demo 1 Day", when: "Today", used: "1.1 GB", status: "Active" },
    { name: "Demo 1 Hour", when: "3 days ago", used: "610 MB", status: "Ended" },
  ],
  recentPayments: [
    { name: "Demo 1 Day", when: "Today · UPI", amount: "₹10", status: "Paid" },
    { name: "Demo 1 Hour", when: "3 days ago · UPI", amount: "₹5", status: "Paid" },
  ],
  places: [
    { name: "Demo Host Shop", when: "Today" },
    { name: "Demo Neighbour Home", when: "3 days ago" },
  ],
};
