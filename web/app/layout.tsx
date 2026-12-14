import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { Suspense } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/layout/Footer";
import AccountNav from "@/components/layout/AccountNav";
import { brand } from "@/lib/brand";
import "./fonts/plex-arabic.css";
import "./globals.css";

/**
 * الخط الموحّد للعربية: IBM Plex Sans Arabic (رخصة SIL OFL) — مستضاف ذاتياً من app/fonts/plex-arabic
 * (ملفات woff2 مقسّمة عربي/لاتيني، الأوزان 300–700 كما في دليل الهوية). لا طلبات إلى Google وقت التصفح.
 */
/** IBM Plex Sans للنصوص اللاتينية وIBM Plex Mono للأكواد والأرقام المرجعية (دليل الهوية v1.0) */
const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});
const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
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
    <html lang="ar" dir="rtl" className={`${plexSans.variable} ${plexMono.variable} h-full`}>
      <body className="flex min-h-full flex-col bg-white font-sans text-ink antialiased">
        <a
          href="#main"
          className="sr-only z-[70] bg-primary px-4 py-3 text-sm font-semibold text-white focus:not-sr-only focus:rounded-sm focus:fixed focus:start-4 focus:top-4"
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
