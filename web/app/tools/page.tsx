import type { Metadata } from "next";
import Link from "next/link";
import { Calculator, FileText } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import { toolSections } from "@/lib/legacy/sections";

export const metadata: Metadata = {
  title: "الأدوات الهندسية المجانية",
  description: "أدوات هندسية مجانية: حصر كميات تقديري من المخطط المعماري، ومنشئ مواصفات عقود المقاولة.",
  alternates: { canonical: "/tools" },
};

const ICONS: Record<string, typeof Calculator> = { "quantities-estimator": Calculator, "contracts-builder": FileText };

export default function ToolsPage() {
  const tools = toolSections();
  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الأدوات المجانية" }]}
        title="الأدوات الهندسية المجانية"
        description="نتائج الأدوات تقديرية وتعتمد على المدخلات والافتراضات المعروضة، ولا تغني عن دراسة مهندس مختص. يمكنك من كل أداة طلب مهندس لتدقيق النتيجة."
      />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <ul className="grid gap-4 md:grid-cols-2">
          {tools.map((t) => {
            const Icon = ICONS[t.key] ?? Calculator;
            return (
              <li key={t.key} className="flex flex-col border border-charcoal/10 bg-white p-6">
                <span className="flex size-11 items-center justify-center bg-charcoal text-gold">
                  <Icon aria-hidden className="size-5" />
                </span>
                <h2 className="mt-4 text-lg font-bold text-charcoal">{t.title}</h2>
                <p className="mt-2 flex-1 text-sm leading-7 text-muted">{t.description}</p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link href={t.href} className="bg-gold px-5 py-2.5 text-sm font-semibold text-charcoal hover:bg-charcoal hover:text-white">
                    افتح الأداة
                  </Link>
                  {t.replacement && (
                    <Link href={t.replacement.href} className="border border-charcoal px-5 py-2.5 text-sm font-semibold text-charcoal hover:bg-charcoal hover:text-white">
                      اطلب مهندساً: {t.replacement.label}
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-8 text-sm text-muted">أدوات أخرى (حاسبات الخرسانة والحديد والطابوق والتكاليف التقديرية) مخطط لها في مرحلة لاحقة، ولا تظهر هنا قبل أن تعمل فعلاً.</p>
      </div>
    </>
  );
}
