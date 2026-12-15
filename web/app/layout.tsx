import type { Metadata } from "next";
import { Inter, Noto_Kufi_Arabic, Noto_Sans_Arabic } from "next/font/google";
import { Suspense } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/layout/Footer";
import AccountNav from "@/components/layout/AccountNav";
import PricesNavLink from "@/components/layout/PricesNavLink";
import { brand } from "@/lib/brand";
import "./globals.css";

/**
 * خطوط الهوية الرسمية (تُنزَّل وقت البناء وتُستضاف ذاتياً — لا طلبات إلى Google وقت التصفح):
 * Noto Kufi Arabic للعناوين وعناصر القائمة · Noto Sans Arabic للنص · Inter للتسميات اللاتينية الصغيرة.
 * ملفات PDF (العقود، تقرير الحصر، تصدير الأدوات) تضمّن خطها الخاص من @fontsource ولا تتأثر.
 */
const kufi = Noto_Kufi_Arabic({ variable: "--font-kufi", subsets: ["arabic", "latin"], weight: ["600", "700"], display: "swap" });
const notoSans = Noto_Sans_Arabic({ variable: "--font-noto", subsets: ["arabic", "latin"], weight: ["400", "500", "600", "700"], display: "swap" });
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], weight: ["400", "500", "600"], display: "swap" });

export const metadata: Metadata = {
  title: { default: `${brand.short} — ${brand.name} | ${brand.tagline}`, template: `%s | ${brand.short}` },
  description: brand.description,
  applicationName: brand.short,
  openGraph: { siteName: `${brand.short} — ${brand.latinName}`, locale: "ar_IQ", type: "website" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className={`${kufi.variable} ${notoSans.variable} ${inter.variable} h-full`}>
      <body className="flex min-h-full flex-col bg-page font-sans text-ink antialiased">
        <a
          href="#main"
          className="sr-only z-[70] bg-primary px-4 py-3 text-sm font-semibold text-white focus:not-sr-only focus:rounded-sm focus:fixed focus:start-4 focus:top-4"
        >
          تخطَّ إلى المحتوى
        </a>
        <Navbar
          prices={
            <Suspense fallback={null}>
              <PricesNavLink />
            </Suspense>
          }
          account={
            <Suspense fallback={<div className="h-11 w-56 animate-pulse rounded-btn bg-surface" aria-hidden />}>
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
