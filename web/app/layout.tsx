import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { Suspense } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/layout/Footer";
import AccountNav from "@/components/layout/AccountNav";
import { brand } from "@/lib/brand";
import "./globals.css";

const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-plex-arabic",
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: `${brand.short} — ${brand.name} | ${brand.tagline}`, template: `%s | ${brand.short}` },
  description: brand.description,
  applicationName: brand.short,
  openGraph: { siteName: `${brand.short} — ${brand.latinName}`, locale: "ar_IQ", type: "website" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className={`${plexArabic.variable} h-full`}>
      <body className="flex min-h-full flex-col bg-white font-sans text-charcoal antialiased">
        <a
          href="#main"
          className="sr-only z-[70] bg-charcoal px-4 py-3 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
        >
          تخطَّ إلى المحتوى
        </a>
        <Navbar
          account={
            <Suspense fallback={<div className="h-10 w-28 animate-pulse rounded-sm bg-sand" aria-hidden />}>
              <AccountNav />
            </Suspense>
          }
        />
        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
