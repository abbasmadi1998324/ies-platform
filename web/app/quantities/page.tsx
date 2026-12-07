import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import PathCards from "@/components/takeoff/PathCards";
import { getCurrentUser } from "@/lib/auth/session";
import { listEstimates } from "@/lib/takeoff/server";
import { fmtDateTime } from "@/lib/format";

export const metadata: Metadata = {
  title: "حصر الكميات | الحلول الهندسية",
  description: "حصر كميات بمخططات كاملة ينفذه مهندس المنصة، أو حصر كميات بمخططات محدودة من المخطط المعماري وفضاءاته مع تقرير PDF وExcel.",
};

export default function QuantitiesPage() {
  return (
    <>
      <PageHeader
        title="حصر الكميات"
        description="اختر المسار حسب المخططات المتوفرة لديك. في المسارين المخطط المعماري شرط أساسي: لا حصر بدونه."
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الخدمات", href: "/services" }, { label: "حصر الكميات" }]}
      />
      <div className="mx-auto max-w-5xl space-y-12 px-6 py-10">
        <section>
          <h2 id="paths-title" className="sr-only">
            مسارات الحصر
          </h2>
          <PathCards headingId="paths-title" />
        </section>
        <Suspense fallback={<Loading />}>
          <MyEstimates />
        </Suspense>
      </div>
    </>
  );
}

async function MyEstimates() {
  const user = await getCurrentUser();
  if (!user) return null;
  const rows = await listEstimates(user.id);
  if (!rows.length) return null;
  return (
    <section aria-labelledby="mine-title">
      <h2 id="mine-title" className="mb-3 text-base font-bold text-charcoal">
        تقارير الحصر بمخططات محدودة
      </h2>
      <ul className="divide-y divide-charcoal/10 border border-charcoal/10 bg-white">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/quantities/estimates/${r.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-sand">
              <span className="text-sm font-semibold text-charcoal">{r.title}</span>
              <span className="text-xs text-muted">
                <span dir="ltr">{r.number}</span> · {fmtDateTime(r.createdAt)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
