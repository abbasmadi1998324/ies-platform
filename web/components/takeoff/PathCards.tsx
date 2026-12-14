import Link from "next/link";
import { ArrowRight, Calculator, FileStack } from "lucide-react";

/**
 * المساران — المخطط المعماري شرط أساسي في كليهما:
 * 1) «بمخططات كاملة»: كل المخططات متوفرة، والكميات تُستخرج من المخططات الفعلية — طلب خدمة في السوق
 *    («حصر كميات المشروع بالكامل»): تصل الطلب عروض المهندسين والشركات (حلّ محل مسار فريق المنصة السابق).
 * 2) «بمخططات محدودة»: المخطط المعماري فقط أو مخططات قليلة؛ تستنتج المنصة الناقص من الفضاءات ومكتبة البيانات الهندسية.
 */
export const takeoffPaths = [
  {
    key: "drawings",
    href: "/services/quantity-surveying/qs-full-project",
    icon: FileStack,
    title: "حصر كميات بمخططات كاملة",
    description: "لديك المخططات كاملة: معمارية وإنشائية وكهربائية وصحية. اطلب الحصر من مهندس أو شركة في المنصة: تُستخرج الكميات من المخططات الفعلية بأبعادها وتفاصيلها.",
    points: ["ترفق مخططاتك مع الطلب، وكلما اكتملت زادت دقة الحصر", "الكميات من الأبعاد الفعلية والجداول — لا من معدلات تقديرية", "تصلك عروض المهندسين والشركات فتقارن بينها وتختار"],
    cta: "اطلب الحصر من مهندس أو شركة",
  },
  {
    key: "estimate",
    href: "/quantities/estimate",
    icon: Calculator,
    title: "حصر كميات بمخططات محدودة",
    description: "لديك المخطط المعماري فقط أو عدد قليل من المخططات. ارفع المخطط المعماري، وتُستخرج فضاءاته (آلياً أو يدوياً)، وتستنتج المنصة الناقص من وظيفة كل فضاء وأبعاده.",
    points: ["المخطط المعماري مطلوب: الفضاءات ووظائفها وأبعادها أساس الحساب", "الكهرباء والصحيات تُستنتج من الفضاءات دون إدخال نقاط أو أطوال", "كل نتيجة موسومة بمصدرها، مع تقرير PDF وExcel"],
    cta: "ارفع المخطط المعماري",
  },
] as const;

export default function PathCards({ headingId }: { headingId?: string }) {
  return (
    <ul className="grid gap-4 md:grid-cols-2" aria-labelledby={headingId}>
      {takeoffPaths.map((p) => (
        <li key={p.key}>
          <Link href={p.href} className="group relative flex h-full flex-col overflow-hidden ies-card p-6 transition-[border-color,box-shadow] hover:border-khaki hover:shadow-md md:p-7">
            <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-olive opacity-0 transition-opacity group-hover:opacity-100" />
            <span className="flex size-14 items-center justify-center rounded-xl bg-primary text-khaki transition-colors group-hover:bg-primary-strong group-hover:text-white">
              <p.icon aria-hidden className="size-6" strokeWidth={1.5} />
            </span>
            <span className="mt-5 text-lg font-bold text-charcoal">{p.title}</span>
            <span className="mt-2 text-sm leading-7 text-muted">{p.description}</span>
            <ul className="mt-4 space-y-1.5 text-xs leading-6 text-charcoal">
              {p.points.map((pt) => (
                <li key={pt} className="flex items-center gap-2">
                  <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-olive" />
                  {pt}
                </li>
              ))}
            </ul>
            <span className="mt-auto flex items-center gap-2 pt-6 text-sm font-semibold text-charcoal group-hover:text-gold-ink">
              {p.cta}
              <ArrowRight aria-hidden className="size-4 rtl:-scale-x-100" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
