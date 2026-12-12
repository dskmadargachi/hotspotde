import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Store } from "lucide-react";
import Logo from "@/components/Logo";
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
          <Link href="/" className="flex items-center gap-2.5 font-extrabold tracking-tight">
            <Logo size={40} />
            Hotspot De
          </Link>
          <Link href="/host" className="flex items-center gap-1.5 rounded-full bg-coal px-3.5 py-2 text-xs font-semibold text-white shadow-soft">
            <Store size={15} aria-hidden /> মালিক লগইন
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
