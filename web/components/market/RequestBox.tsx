import Link from "next/link";
import { Info } from "lucide-react";

/**
 * صندوق طلب الخدمة. في صفحة الخدمة: زر بدء الطلب عبر السوق. في صفحة القسم: إرشاد لاختيار الخدمة.
 * المسار كاملاً داخل المنصة: الطلب ← العروض ← المقارنة ← الاتفاق ← التنفيذ والتسليم في مساحة العمل.
 * الدفع الإلكتروني غير مفعّل — يُذكر ذلك بوضوح.
 * (المسار السابق عبر فريق المنصة لم يعد يستقبل طلبات جديدة فلا يُعرض هنا — lib/legacy/sections.ts)
 */
const STEPS = ["تصف طلبك وترفق ملفاتك", "تصلك عروض المهندسين والشركات المطابقين", "تقارن بين العروض ومقدمي الخدمة وتختار", "تعتمد الاتفاق مع مقدم الخدمة داخل المنصة", "يتم التنفيذ والتسليم في مساحة عمل خاصة بالطلب"];

export default function RequestBox({ categorySlug, serviceSlug }: { categorySlug: string; serviceSlug?: string }) {
  return (
    <aside className="ies-card p-6" aria-label="طلب الخدمة">
      <p className="text-base font-bold text-charcoal">طلب الخدمة</p>
      <ol className="mt-3 space-y-1.5 text-sm leading-7 text-muted" data-testid="request-steps">
        {STEPS.map((s, i) => (
          <li key={s} className="flex gap-2">
            <span aria-hidden className="text-gold-ink">
              {i + 1}.
            </span>
            {s}
          </li>
        ))}
      </ol>
      {serviceSlug ? (
        <>
          <p className="mt-3 text-xs leading-6 text-muted">يمكنك البدء دون حساب، والحساب يُطلب عند الإرسال.</p>
          <Link href={`/services/${categorySlug}/${serviceSlug}/request`} className="mt-4 flex justify-center rounded-sm bg-ies-gold px-4 py-3 text-sm font-semibold text-ies-charcoal hover:bg-ies-gold600 hover:text-ies-charcoal">
            ابدأ الطلب
          </Link>
        </>
      ) : (
        <p className="mt-3 text-sm leading-7 text-muted">اختر الخدمة المطلوبة من القائمة لبدء الطلب عبر المنصة.</p>
      )}
      <p className="mt-4 flex gap-2 border border-info/25 bg-info-soft p-3 text-xs leading-6 text-info rounded-lg">
        <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        الدفع الإلكتروني عبر المنصة غير مفعّل حالياً؛ تُحدَّد طريقة الدفع وجدوله ضمن الاتفاق.
      </p>
    </aside>
  );
}
