"use client";

import "./globals.css";
import { brand } from "@/lib/brand";

/** خطأ في التخطيط الجذري نفسه: صفحة مستقلة بهوية المنصة (بدون الشريط العلوي) */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="flex min-h-screen items-center justify-center bg-white px-6 text-center font-sans text-charcoal antialiased">
        <div>
          <p className="text-sm font-semibold tracking-wide text-muted">
            {brand.short} — {brand.name}
          </p>
          <div aria-hidden className="mx-auto mt-6 h-0.5 w-16 bg-gold" />
          <h1 className="mt-6 text-2xl font-bold">حدث خطأ غير متوقع</h1>
          <p className="mx-auto mt-4 max-w-md leading-8 text-muted">تعذّر تحميل المنصة الآن. أعد المحاولة بعد قليل.</p>
          {error.digest && (
            <p className="mt-3 text-xs text-muted">
              الرقم المرجعي: <span dir="ltr">{error.digest}</span>
            </p>
          )}
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={reset} className="rounded-sm bg-gold px-7 py-3.5 text-sm font-semibold text-charcoal hover:bg-charcoal hover:text-white">
              إعادة المحاولة
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- التخطيط الجذري معطّل هنا */}
            <a href="/" className="rounded-sm border border-charcoal px-7 py-3.5 text-sm font-semibold hover:bg-charcoal hover:text-white">
              العودة للرئيسية
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
