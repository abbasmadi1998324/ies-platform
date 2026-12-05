import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import Navbar from "@/components/Navbar";
import Footer from "@/components/layout/Footer";
import "./globals.css";

const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-plex-arabic",
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "منصة الحلول الهندسية وخدمات البناء",
  description: "منصة عراقية متكاملة لخدمات التصميم والهندسة والبناء",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className={`${plexArabic.variable} h-full`}>
      <body className="flex min-h-full flex-col bg-white font-sans text-charcoal antialiased">
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
