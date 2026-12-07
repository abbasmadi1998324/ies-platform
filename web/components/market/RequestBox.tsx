import Link from "next/link";
import { Info } from "lucide-react";
import { legacyRequestFor } from "@/lib/legacy/sections";

/**
 * صندوق طلب الخدمة. الطلب عبر السوق (عروض من مقدمي الخدمة) لم يُفعَّل بعد — لا زر وهمي.
 * إن وُجد مسار سابق فعّال (فريق المنصة) يُعرض كبديل متاح فعلاً الآن.
 */
export default function RequestBox({ categorySlug }: { categorySlug: string }) {
  const legacy = legacyRequestFor(categorySlug);
  return (
    <aside className="border border-charcoal/10 bg-white p-6" aria-label="طلب الخدمة">
      <p className="text-base font-bold text-charcoal">طلب الخدمة</p>
      <p className="mt-3 flex gap-2 border border-info/25 bg-info-soft p-3 text-sm leading-7 text-info">
        <Info aria-hidden className="mt-1 size-4 shrink-0" />
        استقبال الطلبات وعروض الأسعار من المهندسين والشركات عبر المنصة قيد الإطلاق، ويُفتح عند اكتمال تسجيل مقدمي الخدمة.
      </p>
      {legacy ? (
        <div className="mt-4">
          <p className="text-sm leading-7 text-muted">متاح الآن: اطلبها عبر فريق المنصة مباشرة.</p>
          <Link href={legacy.href} className="mt-3 flex justify-center bg-gold px-4 py-3 text-sm font-semibold text-charcoal hover:bg-charcoal hover:text-white">
            {legacy.label}
          </Link>
        </div>
      ) : null}
      <Link href="/engineers" className="mt-3 flex justify-center border border-charcoal px-4 py-3 text-sm font-semibold text-charcoal hover:bg-charcoal hover:text-white">
        تصفح المهندسين
      </Link>
    </aside>
  );
}
