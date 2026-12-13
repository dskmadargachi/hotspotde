// Hotspot De logo: a house (the host's home/shop) sharing Wi-Fi arcs,
// with a green rupee coin for the earnings the host makes from sharing.
export default function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Hotspot De logo" className="shrink-0">
      <defs>
        <linearGradient id="hd-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#232833" />
          <stop offset="1" stopColor="#0c0e12" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#hd-bg)" />
      {/* house roof + walls */}
      <path d="M14 30 L32 15 L50 30" fill="none" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 28 V46 a3 3 0 0 0 3 3 h20 a3 3 0 0 0 3-3 V28" fill="none" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" />
      {/* Wi-Fi arcs inside the house */}
      <path className="hd-arc" style={{ animationDelay: "0.5s" }} d="M24.5 35.5 a10.5 10.5 0 0 1 15 0" fill="none" stroke="#22c55e" strokeWidth="4" strokeLinecap="round" />
      <path className="hd-arc" style={{ animationDelay: "0.25s" }} d="M27.8 40 a6 6 0 0 1 8.4 0" fill="none" stroke="#22c55e" strokeWidth="4" strokeLinecap="round" />
      <circle cx="32" cy="44.5" r="2.6" fill="#22c55e" />
      {/* rupee coin: earnings from sharing */}
      <circle cx="49" cy="49" r="10" fill="#16a34a" stroke="#0c0e12" strokeWidth="2.5" />
      <text x="49" y="54" textAnchor="middle" fontFamily="system-ui, sans-serif" fontSize="13" fontWeight="800" fill="#ffffff">₹</text>
    </svg>
  );
}
