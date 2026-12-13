// Env refresh 2026-12-13: redeploy to pick up corrected DATABASE_URL.
import type { Metadata, Viewport } from "next";
import "./globals.css";
import RecoveryRedirect from "@/components/RecoveryRedirect";
import BottomNav from "@/components/BottomNav";
import Header, { Footer } from "@/components/Header";
import { LanguageProvider } from "@/components/LanguageProvider";
import { RoleProvider } from "@/components/RoleProvider";
import AnnouncementBanner from "@/components/AnnouncementBanner";
import ChatWidget from "@/components/ChatWidget";
export const metadata: Metadata = {
  title: "Hotspot De — Community Wi-Fi",
  description: "Affordable community Wi-Fi by your neighbours. 1 GB ₹5, 2 GB ₹10, 30 Mbps. Login with WhatsApp OTP.",
  metadataBase: new URL("https://hotspotde.vercel.app"),
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#171a21", viewportFit: "cover" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en"><body className="min-h-dvh font-sans antialiased"><LanguageProvider><RoleProvider><RecoveryRedirect />
      <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4">
        <Header /><AnnouncementBanner />
        <main className="flex-1">{children}</main>
        <Footer />
        {/* Spacer so footer links are never covered by the floating
            bottom nav / chatbot on signed-in screens. */}
        <div aria-hidden className="pb-[calc(7.5rem+env(safe-area-inset-bottom))]" />
      </div>
      <BottomNav /><ChatWidget />
    </RoleProvider></LanguageProvider></body></html>
  );
}
