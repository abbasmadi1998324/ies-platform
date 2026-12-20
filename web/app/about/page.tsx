import type { Metadata } from "next";
import Link from "next/link";
import { Phone } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import { StepsV2 } from "@/components/home/HomeV2";
import { btn } from "@/components/ui/controls";
import { brand } from "@/lib/brand";
import { supportPhone } from "@/lib/market/nav";

export const metadata: Metadata = {
  title: `عن ${brand.fullName}`,
  description: brand.description,
  alternates: { canonical: "/about" },
};

/**
 * عن المنصة: من النصوص المعتمدة الموجودة فقط (وصف المنصة، بيان دورها في التذييل، الرؤية، إجراءات الطلب)
 * دون أرقام أو ادعاءات جديدة.
 */
export default function AboutPage() {
  return (
    <>
      <PageHeader title="عن المنصة" description={brand.description} crumbs={[{ label: "الرئيسية", href: "/" }, { label: "عن المنصة" }]} />
      <section className="bg-page">
        <div className="mx-auto grid max-w-[1200px] gap-6 px-5 py-16 sm:px-6 md:py-20 lg:grid-cols-2">
          <article className="ies-card p-7 md:p-8">
            <h2 className="text-h3-m text-heading md:text-h3">دور المنصة</h2>
            <span aria-hidden className="ies-line mt-3" />
            <p className="mt-4 leading-8 text-ink">
              المنصة وسيط ينظّم الطلب والعروض والاتفاق والتسليم، وتأخذ عمولة معلنة من قيمة الخدمة المكتملة. الدفع الإلكتروني عبر المنصة لم يُفعَّل بعد. الموافقة الإلكترونية لا تغني عن الاعتمادات
              والتراخيص التي يتطلبها القانون لبعض الأعمال.
            </p>
          </article>
          <article className="on-gradient rounded-lg p-7 md:p-8">
            <h2 className="text-h3-m text-on-deep md:text-h3">رؤيتنا</h2>
            <span aria-hidden className="ies-line mt-3" />
            <p className="mt-4 leading-8 text-on-deep-muted">
              بناء بيئة رقمية موثوقة تجعل الخدمات الهندسية أكثر تنظيماً ووضوحاً، وتمنح أصحاب المشاريع والمختصين وسيلة أفضل للتعاون وإنجاز الأعمال.
            </p>
          </article>
        </div>
      </section>
      <div className="border-t border-line">
        <StepsV2 />
      </div>
      <section className="bg-alt">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start gap-6 px-5 py-14 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-h3-m text-heading md:text-h3">خدمة العملاء</h2>
            <p className="mt-2 flex items-center gap-2 text-ink">
              <Phone aria-hidden className="size-4 text-primary" />
              <a href={`tel:${supportPhone.tel}`} dir="ltr" className="font-label font-medium text-primary underline-offset-4 hover:underline">
                {supportPhone.display}
              </a>
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/services" className={`${btn.primary} min-h-12 px-6`}>
              تقديم طلب
            </Link>
            <Link href="/join" className={`${btn.secondary} min-h-12 px-6`}>
              الانضمام كمقدّم خدمة
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
