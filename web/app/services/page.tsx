import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import Services from "@/components/sections/Services";
import HowItWorks from "@/components/sections/HowItWorks";

export const metadata: Metadata = {
  title: "الخدمات | الحلول الهندسية",
  description: "التندرات والعقود، حصر الكميات، مراجعة التصاميم، وطلب التصميم الهندسي — خدمات هندسية في العراق.",
};

export default function ServicesPage() {
  return (
    <>
      <section className="blueprint-grid border-b border-charcoal/10">
        <div className="mx-auto max-w-7xl px-6 pb-16 pt-10 md:pb-20">
          <nav aria-label="مسار التنقل" className="flex items-center gap-1.5 text-xs text-muted">
            <Link href="/" className="hover:text-charcoal">
              الرئيسية
            </Link>
            <ChevronLeft aria-hidden className="size-3.5 ltr:rotate-180" />
            <span aria-current="page" className="text-charcoal">
              الخدمات
            </span>
          </nav>
          <div className="mt-12 max-w-3xl">
            <div className="flex items-center gap-3 text-sm text-muted">
              <span aria-hidden className="h-px w-8 bg-gold" />
              المرحلة الأولى من المنصة
            </div>
            <h1 className="mt-4 text-3xl font-bold leading-snug text-charcoal md:text-5xl">خدماتنا الهندسية</h1>
            <p className="mt-6 text-base leading-9 text-muted md:text-lg">
              أربع خدمات أساسية تغطي احتياجات مشروعك من التصميم والمراجعة إلى حصر الكميات والتعاقد مع
              المنفذين. اختر الخدمة المناسبة وأرسل طلبك خلال دقائق.
            </p>
          </div>
        </div>
      </section>

      <Services showHeading={false} />
      <HowItWorks />
    </>
  );
}
