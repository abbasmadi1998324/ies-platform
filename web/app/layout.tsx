import type { Metadata } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";
import Navbar from "@/components/Navbar";
import { MobileBell, TabBarFallback, TabBarSlot } from "@/components/layout/MobileSlots";
import Footer from "@/components/layout/Footer";
import AccountNav from "@/components/layout/AccountNav";
import PricesNavLink from "@/components/layout/PricesNavLink";
import { brand } from "@/lib/brand";
import { SEO_KEYWORDS, SITE_URL, jsonLdText, siteJsonLd } from "@/lib/seo";
/**
 * خطوط الهوية الرسمية — مستضافة ذاتياً من حزم @fontsource (لا اتصال بـ Google لا وقت البناء ولا وقت التصفح):
 * Noto Kufi Arabic للعناوين وعناصر القائمة · Noto Sans Arabic للنص · Inter للتسميات اللاتينية الصغيرة.
 * - الحروف العربية عبر next/font/local مع preload (النص الأكبر في الصفحة عربي، فيُطلب خطه مبكراً مع HTML).
 * - الحروف اللاتينية وInter عبر ملفات CSS من @fontsource (بـ unicode-range، تُنزَّل فقط إن احتاجتها الصفحة).
 * adjustFontFallback: false كي لا يلتقط خط Arial البديل الحروف اللاتينية قبل ملفاتها؛ سلسلة العائلات في app/globals.css.
 * ملفات PDF (العقود، تقرير الحصر، تصدير الأدوات) تضمّن خطها الخاص ولا تتأثر.
 */
import "@fontsource/noto-sans-arabic/latin-400.css";
import "@fontsource/noto-sans-arabic/latin-500.css";
import "@fontsource/noto-sans-arabic/latin-600.css";
import "@fontsource/noto-sans-arabic/latin-700.css";
import "@fontsource/noto-kufi-arabic/latin-600.css";
import "@fontsource/noto-kufi-arabic/latin-700.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "./globals.css";

const notoArabic = localFont({
  src: [
    { path: "../node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-noto",
  display: "swap",
  adjustFontFallback: false,
});
const kufiArabic = localFont({
  src: [
    { path: "../node_modules/@fontsource/noto-kufi-arabic/files/noto-kufi-arabic-arabic-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../node_modules/@fontsource/noto-kufi-arabic/files/noto-kufi-arabic-arabic-700-normal.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-kufi",
  display: "swap",
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  // العنوان الأساسي: تُبنى عليه الروابط الكاملة (canonical وصور المشاركة)
  metadataBase: new URL(SITE_URL),
  title: { default: `${brand.short} — ${brand.name} | ${brand.tagline}`, template: `%s | ${brand.short}` },
  description: brand.description,
  applicationName: brand.short,
  keywords: SEO_KEYWORDS,
  openGraph: { siteName: `${brand.short} — ${brand.latinName}`, locale: "ar_IQ", type: "website" },
  twitter: { card: "summary_large_image" },
  // رمز التحقق من Google Search Console (يُضبط من متغير البيئة؛ بدونه لا يُضاف شيء)
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ar" dir="rtl" className={`${notoArabic.variable} ${kufiArabic.variable} h-full`}>
      <body className="flex min-h-full flex-col bg-page font-sans text-ink antialiased">
        {/* بيانات منظمة لمحركات البحث: اسم المنصة بالعربي والإنجليزي، الشعار، رقم خدمة العملاء */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(siteJsonLd()) }} />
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
          tabbar={
            <Suspense fallback={<TabBarFallback />}>
              <TabBarSlot />
            </Suspense>
          }
          bell={
            <Suspense fallback={null}>
              <MobileBell />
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
