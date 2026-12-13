// Clearly-labelled demo figures for logged-out visitors only.
// Logged-in guests always see real data from /api/guest/summary.
export const DEMO_GUEST = {
  phoneMasked: "+91 98•••••210",
  memberSince: "Dec 2026",
  currentPack: { name: "Demo 2 GB", timeLeft: "20 h", ringPct: 70, dataUsed: "600 MB", dataTotal: "2.0 GB", dataLeft: "1.4 GB", dataPct: 30, speed: "30 Mbps", location: "Demo Host Shop", ends: "Tomorrow, 8:39 pm" },
  last30: { sessions: "26", data: "5.0 GB", minutes: "1,430", spent: "₹150" },
  usage14d: [42, 28, 55, 18, 64, 30, 48, 22, 58, 35, 66, 26, 60, 52],
  usageTotal: "4.3 GB",
  recentPacks: [
    { name: "Demo 2 GB", when: "Today", used: "600 MB", status: "Active" },
    { name: "Demo 1 GB", when: "3 days ago", used: "610 MB", status: "Ended" },
  ],
  recentPayments: [
    { name: "Demo 2 GB", when: "Today · UPI", amount: "₹10", status: "Paid" },
    { name: "Demo 1 GB", when: "3 days ago · UPI", amount: "₹5", status: "Paid" },
  ],
  places: [
    { name: "Demo Host Shop", when: "Today" },
    { name: "Demo Neighbour Home", when: "3 days ago" },
  ],
};
