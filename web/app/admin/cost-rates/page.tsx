import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import PageHeader from "@/components/ui/PageHeader";
import AdminNav from "@/components/admin/AdminNav";
import Loading from "@/components/ui/Loading";
import CostRatesForm from "@/components/admin/CostRatesForm";
import { requireUser } from "@/lib/auth/session";
import { DEFAULT_COST_RATES } from "@/config/cost-estimator";
import { COST_FIELD_GROUPS, COST_FIELDS, getPath } from "@/lib/cost/fields";
import { loadCostRates } from "@/lib/cost/server";

export const metadata: Metadata = { title: "أسعار حاسبة الكلفة | لوحة الإدارة", robots: { index: false } };

export default function CostRatesPage() {
  return (
    <>
      <PageHeader title="أسعار حاسبة الكلفة" crumbs={[{ label: "لوحة الإدارة", href: "/admin" }, { label: "أسعار حاسبة الكلفة" }]} />
      <AdminNav current="/admin/cost-rates" />
      <div className="mx-auto max-w-5xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <Content />
        </Suspense>
      </div>
    </>
  );
}

async function Content() {
  await requireUser(["admin"], "/admin/cost-rates");
  const rates = await loadCostRates();
  const pick = (o: unknown) => Object.fromEntries(COST_FIELDS.map((f) => [f.path, Number(getPath(o, f.path))]));
  return (
    <div className="space-y-6">
      <p className="text-sm leading-7 text-muted">
        هذه الأسعار تستعملها{" "}
        <Link href="/tools/cost" className="font-semibold text-primary underline">
          حاسبة كلفة البناء
        </Link>{" "}
        فوراً بعد الحفظ، ويظهر للزائر تاريخ آخر تحديث ({rates.updatedOn}). راجعها كل شهر أو عند تغيّر أسعار الحديد والسمنت. كل تعديل يُسجَّل في سجل العمليات.
      </p>
      <CostRatesForm groups={COST_FIELD_GROUPS} values={pick(rates)} defaults={pick(DEFAULT_COST_RATES)} />
    </div>
  );
}
