import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FilePlus2 } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import { btn } from "@/components/ui/controls";
import { getCurrentUser } from "@/lib/auth/session";
import { listContracts } from "@/lib/contracts/queries";
import { specTypeInfo, specTypes } from "@/lib/contracts/library";
import { typeInfo } from "@/lib/contracts/v1/types";
import { fmtDateTime } from "@/lib/format";

export const metadata: Metadata = {
  title: "منشئ العقود | الحلول الهندسية",
  description: "إعداد عقد مقاولة (تسليم مفتاح، هيكل، تشطيبات، مقاولة ثانوية، أعمال تخصصية) من فقرات عمل يتفق عليها الطرفان فقرةً فقرة، ويصدر كملف PDF واحد.",
};

export default function ContractsPage() {
  return (
    <>
      <PageHeader
        title="منشئ عقود المقاولة"
        description="العقد يُبنى من فقرات عمل، ولكل فقرة سؤال واضح: يجيب الطرف الأول، ويوافق الطرف الثاني أو يقترح تعديلاً، وتُكتب المواصفة النهائية المتفق عليها. لا يصدر العقد قبل حسم كل فقرة إلزامية، ويصدر كملف PDF واحد."
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "العقود" }]}
        actions={
          <Link href="/contracts/new" className={btn.primary}>
            <FilePlus2 className="size-4" /> عقد جديد
          </Link>
        }
      />
      <div className="mx-auto max-w-5xl space-y-10 px-6 py-10">
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {specTypes.map((t) => (
            <Link key={t.value} href={`/contracts/new?type=${t.value}`} className="group border border-charcoal/10 bg-white p-5 transition-colors hover:border-charcoal/40">
              <p className="font-bold text-charcoal">{t.label}</p>
              <p className="mt-2 text-sm leading-7 text-muted">{t.description}</p>
              <p className="mt-3 text-xs font-semibold text-charcoal underline-offset-4 group-hover:underline">ابدأ هذا العقد</p>
            </Link>
          ))}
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
  if (!user) {
    return (
      <p className="border border-dashed border-charcoal/20 p-6 text-center text-sm text-muted">
        يمكنك البدء بدون تسجيل. لعرض عقودك السابقة{" "}
        <Link href="/login?next=/contracts" className="font-semibold text-charcoal underline underline-offset-4">
          سجّل الدخول
        </Link>
        .
      </p>
    );
  }
  const rows = await listContracts(user.id);
  if (!rows.length) return <p className="border border-dashed border-charcoal/20 p-6 text-center text-sm text-muted">لا توجد عقود بعد.</p>;
  return (
    <section>
      <h2 className="mb-3 text-base font-bold text-charcoal">عقودي</h2>
      <ul className="divide-y divide-charcoal/10 border border-charcoal/10 bg-white">
        {rows.map((c) => (
          <li key={c.id}>
            <Link href={`/contracts/${c.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-sand">
              <span>
                <span className="block text-sm font-semibold text-charcoal">{c.title ?? specTypeInfo(c.type)?.label ?? typeInfo(c.type)?.label}</span>
                <span className="text-xs text-muted">
                  {c.number ? <span dir="ltr">{c.number}</span> : "بدون رقم"} · آخر تعديل {fmtDateTime(c.updatedAt)}
                </span>
              </span>
              <span className={`rounded-sm px-2 py-1 text-xs font-medium ${c.status === "issued" ? "bg-charcoal text-white" : "bg-sand text-muted"}`}>
                {c.status === "issued" ? "صادر" : "مسودة"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
