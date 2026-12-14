"use client";

import { useEffect } from "react";
import Button from "@/components/ui/Button";

/** صفحة الخطأ العامة بهوية المنصة — لا تعرض تفاصيل الخطأ التقنية للمستخدم، فقط رقماً مرجعياً للدعم */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <section className="blueprint-grid flex min-h-[60vh] items-center justify-center px-6 py-24 text-center">
      <div>
        <div aria-hidden className="mx-auto h-0.5 w-16 bg-ies-gold" />
        <h1 className="mt-6 text-2xl font-semibold text-primary md:text-3xl">حدث خطأ غير متوقع</h1>
        <p className="mx-auto mt-4 max-w-md leading-8 text-muted">
          لم نتمكن من عرض هذه الصفحة الآن. بياناتك المحفوظة لم تتأثر. أعد المحاولة، وإن تكرر الخطأ تواصل مع إدارة المنصة.
        </p>
        {error.digest && (
          <p className="mt-3 text-xs text-muted">
            الرقم المرجعي: <span dir="ltr" className="font-mono">{error.digest}</span>
          </p>
        )}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center justify-center rounded-sm bg-gold px-7 py-3.5 text-sm font-semibold text-white transition-colors duration-200 hover:bg-primary-strong hover:text-white"
          >
            إعادة المحاولة
          </button>
          <Button href="/" variant="outline">
            العودة للرئيسية
          </Button>
        </div>
      </div>
    </section>
  );
}
