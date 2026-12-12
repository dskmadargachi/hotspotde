import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Store, Wifi } from "lucide-react";
import "./globals.css";
import RecoveryRedirect from "@/components/RecoveryRedirect";
import BottomNav from "@/components/BottomNav";
export const metadata: Metadata = {
  title: "Hotspot De — Community Wi-Fi",
  description: "Affordable community Wi-Fi by your neighbours. ₹5/hour, ₹10/day. Login with WhatsApp OTP.",
  metadataBase: new URL("https://portal.hotspotde.in"),
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#171a21" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en"><body className="min-h-dvh font-sans antialiased"><RecoveryRedirect />
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4">
        <header className="flex items-center justify-between py-4">
          <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight">
            <span aria-hidden className="grid h-10 w-10 place-items-center rounded-2xl bg-coal text-white"><Wifi size={20} strokeWidth={2.4} /></span>
            Hotspot De
          </Link>
          <Link href="/host" className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-semibold shadow-soft">
            <Store size={15} aria-hidden /> Host
          </Link>
        </header>
        <main className="flex-1 pb-32">{children}</main>
        <footer className="pb-28 text-center text-[11px] leading-relaxed text-ink/45">
          Hotspot De · hotspotde.in · PM-WANI compliant community Wi-Fi
          <br />Support: support@hotspotde.in
        </footer>
      </div>
      <BottomNav />
    </body></html>
  );
}
