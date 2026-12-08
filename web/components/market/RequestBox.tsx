import Link from "next/link";
import { Info } from "lucide-react";
import { legacyRequestFor } from "@/lib/legacy/sections";

/**
 * صندوق طلب الخدمة. في صفحة الخدمة: زر بدء الطلب عبر السوق (يعمل فعلاً — المرحلة 3).
 * في صفحة القسم: إرشاد لاختيار الخدمة. الاتفاق والدفع عبر المنصة لم يُفعَّلا بعد — يُذكر ذلك بوضوح.
 */
export default function RequestBox({ categorySlug, serviceSlug }: { categorySlug: string; serviceSlug?: string }) {
  const legacy = legacyRequestFor(categorySlug);
  return (
    <aside className="border border-charcoal/10 bg-white p-6" aria-label="طلب الخدمة">
      <p className="text-base font-bold text-charcoal">طلب الخدمة</p>
      {serviceSlug ? (
        <>
          <p className="mt-3 text-sm leading-7 text-muted">صف طلبك وأرفق ملفاتك؛ يصل إلى المهندسين والشركات المطابقين فيقدمون عروضهم وتقارن بينها وتختار. يمكنك البدء دون حساب، والحساب يُطلب عند الإرسال.</p>
          <Link href={`/services/${categorySlug}/${serviceSlug}/request`} className="mt-4 flex justify-center bg-gold px-4 py-3 text-sm font-semibold text-charcoal hover:bg-charcoal hover:text-white">
            ابدأ الطلب
          </Link>
        </>
      ) : (
        <p className="mt-3 text-sm leading-7 text-muted">اختر الخدمة المطلوبة من القائمة لبدء الطلب عبر المنصة.</p>
      )}
      <p className="mt-4 flex gap-2 border border-info/25 bg-info-soft p-3 text-xs leading-6 text-info">
        <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        إعداد الاتفاق والدفع والتنفيذ عبر المنصة بعد اختيار العرض قيد الإطلاق في المرحلة القادمة.
      </p>
      {legacy ? (
        <div className="mt-4">
          <p className="text-sm leading-7 text-muted">أو اطلبها عبر فريق المنصة مباشرة (المسار السابق):</p>
          <Link href={legacy.href} className="mt-2 flex justify-center border border-charcoal px-4 py-2.5 text-sm font-semibold text-charcoal hover:bg-charcoal hover:text-white">
            {legacy.label}
          </Link>
        </div>
      ) : null}
    </aside>
  );
}
