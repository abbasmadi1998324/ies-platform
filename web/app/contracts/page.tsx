import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, Briefcase, Home } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import { getCurrentUser } from "@/lib/auth/session";
import { listContracts } from "@/lib/contracts/queries";
import { specTypeInfo, specTypes } from "@/lib/contracts/library";
import { houseTypes } from "@/lib/contracts/house";
import { typeInfo } from "@/lib/contracts/v1/types";
import { fmtDateTime } from "@/lib/format";

export const metadata: Metadata = {
  title: "العقود الهندسية",
  description: "عقد بناء منزل سكني (هيكل، تشطيبات، تسليم مفتاح) بالفقرات الأساسية، أو عقد احترافي شامل للمناقصات والمقاولات. يصدر كملف PDF بصيغة عراقية.",
};

export default function ContractsPage() {
  return (
    <>
      <PageHeader
        title="العقود الهندسية"
        description="قسمان: عقد بناء منزل سكني بالفقرات الأساسية (اختيار وكتابة)، وعقد احترافي شامل لكل الفقرات للمناقصات والمقاولات. يصدر العقد كملف PDF واحد بصيغة عراقية."
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الأدوات الهندسية", href: "/tools" }, { label: "العقود" }]}
      />
      <div className="mx-auto max-w-5xl space-y-12 px-6 py-10">
        <section aria-labelledby="house-title">
          <h2 id="house-title" className="flex items-center gap-2 text-lg font-semibold text-heading">
            <Home aria-hidden className="size-5 text-gold-ink" /> عقد بناء منزل سكني
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-7 text-muted">أهم تفاصيل البناء فقط: لكل فقرة تختار النوع وتكتب التفاصيل، والفقرات الثانوية اختيارية تضيفها إذا احتجتها.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {houseTypes.map((t) => (
              <Link key={t.value} href={`/contracts/new?kind=house&type=${t.value}`} className="group ies-card flex flex-col p-5 transition-colors hover:border-gray/50">
                <p className="font-bold text-charcoal">{t.label}</p>
                <p className="mt-2 text-sm leading-7 text-muted">{t.description}</p>
                <p className="mt-auto flex items-center gap-1.5 pt-3 text-xs font-semibold text-charcoal underline-offset-4 group-hover:underline">
                  ابدأ العقد <ArrowLeft aria-hidden className="size-3.5 ltr:rotate-180" />
                </p>
              </Link>
            ))}
          </div>
        </section>

        <section aria-labelledby="pro-title">
          <h2 id="pro-title" className="flex items-center gap-2 text-lg font-semibold text-heading">
            <Briefcase aria-hidden className="size-5 text-gold-ink" /> عقد احترافي
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-7 text-muted">
            عقد شامل لكل الفقرات يصلح للمناقصات والمقاولات: لكل فقرة سؤال يجيب عنه الطرف الأول ويوافق الطرف الثاني أو يقترح تعديلاً، وتقدر تضيف فقرات ومجموعات وشروطاً خاصة.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {specTypes.map((t) => (
              <Link key={t.value} href={`/contracts/new?type=${t.value}`} className="group ies-card flex flex-col p-5 transition-colors hover:border-gray/50">
                <p className="font-bold text-charcoal">{t.label}</p>
                <p className="mt-2 text-sm leading-7 text-muted">{t.description}</p>
                <p className="mt-auto flex items-center gap-1.5 pt-3 text-xs font-semibold text-charcoal underline-offset-4 group-hover:underline">
                  ابدأ العقد <ArrowLeft aria-hidden className="size-3.5 ltr:rotate-180" />
                </p>
              </Link>
            ))}
          </div>
        </section>
        <Suspense fallback={<Loading />}>
          <MyContracts />
        </Suspense>
        <p className="text-xs leading-6 text-muted">
          المنصة ليست طرفاً في العقود ولا تراجع محتواها. الأداة تساعد الطرفين على حسم كل النقاط كتابةً قبل التوقيع. يُنصح بمراجعة العقد مع مهندس أو محامٍ.
        </p>
      </div>
    </>
  );
}

async function MyContracts() {
  const user = await getCurrentUser();
  if (!user?.phone) {
    return (
      <p className="border border-dashed border-line p-6 text-center text-sm text-muted rounded-lg">
        إنشاء العقود للأعضاء المسجّلين، ومجاني.{" "}
        <Link href="/register?next=/contracts" className="font-semibold text-charcoal underline underline-offset-4">
          أنشئ حساباً
        </Link>{" "}
        أو{" "}
        <Link href="/login?next=/contracts" className="font-semibold text-charcoal underline underline-offset-4">
          سجّل الدخول
        </Link>
        .
      </p>
    );
  }
  const rows = await listContracts(user.id);
  if (!rows.length) return <p className="border border-dashed border-line p-6 text-center text-sm text-muted rounded-lg">لا توجد عقود بعد.</p>;
  return (
    <section>
      <h2 className="mb-3 text-base font-semibold text-heading">عقودي</h2>
      <ul className="divide-y divide-line ies-card">
        {rows.map((c) => (
          <li key={c.id}>
            <Link href={`/contracts/${c.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-sand">
              <span>
                <span className="block text-sm font-semibold text-charcoal">{c.title ?? specTypeInfo(c.type)?.label ?? typeInfo(c.type)?.label}</span>
                <span className="text-xs text-muted">
                  {c.number ? <span dir="ltr">{c.number}</span> : "بدون رقم"} · آخر تعديل {fmtDateTime(c.updatedAt)}
                </span>
              </span>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${c.status === "issued" ? "bg-primary text-white" : "bg-sand text-muted"}`}>
                {c.status === "issued" ? "صادر" : "مسودة"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
