import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Box, Calculator, Download, FileSignature, ListChecks, UserRoundCheck, Wallet } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import IconTile from "@/components/ui/IconTile";
import Badge from "@/components/ui/Badge";
import Alert from "@/components/ui/Alert";
import { toolSections } from "@/lib/legacy/sections";

export const metadata: Metadata = {
  title: "الأدوات الهندسية",
  description: "أدوات هندسية تعملها المنصة تلقائياً: حصر الكميات من المخطط، والعقود الهندسية بصيغة عراقية وملف PDF.",
  alternates: { canonical: "/tools" },
};

const ICONS: Record<string, typeof Calculator> = { "quantities-estimator": Calculator, "contracts-builder": FileSignature };

/** شرح خطوات كل أداة ومخرجاتها — عرض فقط، الأدوات نفسها لم تتغير */
const GUIDE: Record<string, { steps: string[]; outputs: string[] }> = {
  "quantities-estimator": {
    steps: ["اختر مسار الحصر المناسب لمخططاتك", "ارفع المخطط المعماري أو أدخل الفضاءات وأبعادها", "راجع الافتراضات والمعادلات والأسعار وعدّلها", "اطّلع على النتائج مجمّعة حسب البند"],
    outputs: ["جدول كميات تقديري", "تقدير كلفة بالأسعار المعتمدة", "حفظ التقديرات والرجوع إليها", "تنزيل Excel وPDF"],
  },
  "contracts-builder": {
    steps: ["اختر نوع العقد وأدخل بيانات الطرفين", "احسم البنود الإلزامية والاختيارية", "أدخل مبلغ العقد والدفعات ومدة التنفيذ", "راجع التحذيرات ثم أصدر العقد"],
    outputs: ["مسودة محفوظة تلقائياً", "قائمة بالبنود غير المحسومة", "عقد بصيغة عراقية", "ملف PDF للطباعة والتوقيع"],
  },
};

export default function ToolsPage() {
  const tools = toolSections();
  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الأدوات الهندسية" }]}
        title="الأدوات الهندسية"
        description="أدوات تعملها المنصة تلقائياً بإدخال البيانات والحساب الآلي، وتختلف عن الخدمات الهندسية (طلب تصميم، مراجعة، استشارة) التي ينفذها مهندسون وشركات."
      />
      <div className="mx-auto max-w-7xl px-6 py-12">
        <Alert tone="info" title="نتائج تقديرية">
          نتائج الأدوات تعتمد على المدخلات والافتراضات المعروضة، ولا تغني عن دراسة مهندس مختص.
        </Alert>

        <Link href="/tools/cost" className="mt-10 flex flex-wrap items-center gap-4 ies-card p-6 hover:bg-sand">
          <IconTile icon={Wallet} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-heading">كم تكلف بنايتك؟</h2>
              <Badge tone="ok" dot>
                مجانية
              </Badge>
            </div>
            <p className="mt-2 text-sm leading-7 text-muted">جاوب على أسئلة بسيطة واعرف كلفة الهيكل أو التشطيب أو تسليم المفتاح حسب محافظتك، مع تفصيل المراحل ومدة التنفيذ وتقرير PDF.</p>
          </div>
          <ArrowLeft aria-hidden className="size-5 text-gold-ink" />
        </Link>

        <Link href="/plan-3d" className="mt-4 flex flex-wrap items-center gap-4 ies-card p-6 hover:bg-sand">
          <IconTile icon={Box} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-heading">حوّل مخططك إلى 3D</h2>
              <Badge tone="ok" dot>
                مجانية
              </Badge>
            </div>
            <p className="mt-2 text-sm leading-7 text-muted">ارفع المسقط الأفقي وشاهده نموذجاً ثلاثي الأبعاد، ونزّل صورة أو نموذج GLB — مجاناً للأعضاء.</p>
          </div>
          <ArrowLeft aria-hidden className="size-5 text-gold-ink" />
        </Link>

        <ul className="mt-10 grid gap-6 lg:grid-cols-2">
          {tools.map((t) => {
            const Icon = ICONS[t.key] ?? Calculator;
            const g = GUIDE[t.key];
            return (
              <li key={t.key} className="flex flex-col ies-card">
                <div className="flex items-start gap-4 p-6">
                  <IconTile icon={Icon} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-heading">{t.title}</h2>
                      <Badge tone="ok" dot>
                        مجانية
                      </Badge>
                    </div>
                    <p className="mt-2 text-sm leading-7 text-muted">{t.description}</p>
                  </div>
                </div>
                {g && (
                  <div className="grid flex-1 gap-px border-y border-line bg-line sm:grid-cols-2">
                    <div className="bg-white p-6">
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-charcoal">
                        <ListChecks aria-hidden className="size-4 text-gold-ink" /> خطوات الاستخدام
                      </h3>
                      <ol className="mt-4 space-y-3">
                        {g.steps.map((s, i) => (
                          <li key={s} className="flex gap-3 text-sm leading-6 text-charcoal">
                            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gold-soft text-xs font-bold text-gold-ink ring-1 ring-khaki/60">{i + 1}</span>
                            {s}
                          </li>
                        ))}
                      </ol>
                    </div>
                    <div className="bg-surface-2 p-6">
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-charcoal">
                        <Download aria-hidden className="size-4 text-gold-ink" /> المخرجات
                      </h3>
                      <ul className="mt-4 space-y-2.5">
                        {g.outputs.map((o) => (
                          <li key={o} className="flex gap-2 text-sm leading-6 text-muted">
                            <span aria-hidden className="mt-2.5 size-1.5 shrink-0 bg-ies-gold" />
                            {o}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap gap-3 p-6">
                  <Link
                    href={t.href}
                    className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-gold px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-strong hover:text-white"
                  >
                    افتح الأداة
                    <ArrowLeft aria-hidden className="size-4 ltr:rotate-180" />
                  </Link>
                  {t.replacement && (
                    <Link
                      href={t.replacement.href}
                      className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-primary px-5 text-sm font-semibold text-charcoal transition-colors hover:bg-primary-strong hover:text-white"
                    >
                      <UserRoundCheck aria-hidden className="size-4" />
                      اطلب مهندساً: {t.replacement.label}
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
