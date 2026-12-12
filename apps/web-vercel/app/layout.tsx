import type { Metadata, Viewport } from "next";
import "./globals.css";
import RecoveryRedirect from "@/components/RecoveryRedirect";
export const metadata: Metadata = {
  title: "Hotspot De — Community Wi-Fi",
  description: "Affordable community Wi-Fi by your neighbours. ₹5/hour, ₹10/day. Login with WhatsApp OTP.",
  metadataBase: new URL("https://portal.hotspotde.in"),
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#17613a" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en"><body className="min-h-dvh font-sans antialiased"><RecoveryRedirect />
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4">
        <a href="/" className="flex items-center gap-2 font-bold text-leaf-700"><span aria-hidden className="grid h-9 w-9 place-items-center rounded-xl bg-leaf-600 text-lg text-white">📶</span>Hotspot De</a>
        <nav className="flex gap-4 text-sm font-medium"><a className="hover:text-leaf-600" href="/login">Guest Login</a><a className="hover:text-leaf-600" href="/host">Host Dashboard</a></nav>
      </header>
      <main className="mx-auto w-full max-w-5xl px-4 pb-16">{children}</main>
      <footer className="mx-auto w-full max-w-5xl px-4 pb-8 text-xs text-ink/50">Hotspot De · hotspotde.in · PM-WANI compliant community Wi-Fi · Support: support@hotspotde.in</footer>
    </body></html>
  );
}
