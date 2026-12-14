import type { Metadata } from "next";
import Link from "next/link";
import PageHeader from "@/components/ui/PageHeader";
import { legacySections } from "@/lib/legacy/sections";

export const metadata: Metadata = { title: "الأقسام السابقة للمنصة", robots: { index: false } };

const STATE: Record<string, string> = { tool: "أداة فعالة", archived: "مؤرشف", active: "فعال" };

export default function LegacyPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الأقسام السابقة" }]}
        title="الأقسام السابقة للمنصة"
        description="أقسام النموذج السابق (قبل التحول إلى سوق الخدمات الهندسية). لم يُحذف شيء: الطلبات القائمة تبقى متاحة لأصحابها، وبعض الأقسام ما زال يستقبل طلبات جديدة حتى يحل محلها مسار السوق."
      />
      <div className="mx-auto max-w-5xl px-6 py-10">
        <ul className="divide-y divide-line ies-card">
          {legacySections.map((s) => (
            <li key={s.key} className="flex flex-col gap-3 p-5 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="font-semibold text-charcoal">{s.title}</p>
                <p className="mt-1 text-sm leading-7 text-muted">{s.description}</p>
                <p className="mt-1 text-xs text-muted">
                  {STATE[s.state]}
                  {s.state === "archived" && (s.acceptsNew ? " — يستقبل طلبات جديدة مؤقتاً" : " — لا يستقبل طلبات جديدة")}
                </p>
              </div>
              <div className="flex shrink-0 gap-2 text-sm">
                {s.href !== "/legacy" && (
                  <Link href={s.href} className="rounded-sm border border-line bg-white px-4 py-2 text-charcoal transition hover:border-primary hover:bg-primary-strong hover:text-white">
                    فتح
                  </Link>
                )}
                {s.replacement && (
                  <Link href={s.replacement.href} className="rounded-sm bg-gold px-4 py-2 text-white transition hover:bg-primary-strong hover:text-white">
                    البديل: {s.replacement.label}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-muted">
          <Link href="/legacy/home" className="underline hover:text-charcoal">الصفحة الرئيسية السابقة</Link> · <Link href="/legacy/services" className="underline hover:text-charcoal">صفحة الخدمات السابقة</Link>
        </p>
      </div>
    </>
  );
}
