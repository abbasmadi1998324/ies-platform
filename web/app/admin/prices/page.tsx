import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import AdminNav from "@/components/admin/AdminNav";
import Loading from "@/components/ui/Loading";
import Badge from "@/components/ui/Badge";
import MigrationPending from "@/components/tools/MigrationPending";
import PriceTable, { GovernoratePicker } from "@/components/tools/PriceTable";
import { FxForm, PriceReportForm, RejectReport } from "@/components/tools/AdminTools";
import { requireUser } from "@/lib/auth/session";
import { one } from "@/lib/market/params";
import { GOVERNORATES, PRICE_KEYS, type Governorate } from "@/config/tools";
import { listFx, listPriceReports, loadPriceTable, loadToolConfig } from "@/lib/tools/server";
import { GOVERNORATE_AR, MATERIAL_AR, SOURCE_AR, type PriceSource } from "@/lib/tools/shared/labels";
import { fmtNum } from "@/lib/tools/shared/units";
import { fmtDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "مؤشر الأسعار | لوحة الإدارة", robots: { index: false } };

export default function AdminPricesPage({ searchParams }: PageProps<"/admin/prices">) {
  return (
    <>
      <PageHeader
        title="مؤشر أسعار المواد"
        description="إدخال أسعار المواد لكل محافظة بتاريخها ومصدرها. السعر المعروض هو الوسيط لنافذة التقارير الحديثة بعد استبعاد الشاذ (المدد من «قواعد مؤشر الأسعار» في إعدادات الأدوات). السعر القديم يوقف حساب الكلفة في الأدوات ويظهر «قيد التحديث». لا تُحذف التقارير؛ الاستبعاد يُسجَّل مع سببه."
        crumbs={[{ label: "لوحة الإدارة", href: "/admin" }, { label: "مؤشر الأسعار" }]}
      />
      <AdminNav current="/admin/prices" />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <Suspense fallback={<Loading />}>
          <Content searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser(["admin"], "/admin/prices");
  const raw = one(await searchParams, "gov");
  const gov: Governorate = raw && (GOVERNORATES as string[]).includes(raw) ? (raw as Governorate) : "baghdad";
  const cfg = await loadToolConfig();
  const [{ table, fx, ready }, fxList, reports] = await Promise.all([loadPriceTable(cfg.data), listFx(5), listPriceReports({ governorate: gov, limit: 100 })]);
  return (
    <div className="space-y-10">
      {!ready && <MigrationPending />}
      <p className="text-sm">
        <Link href="/tools/prices" className="font-semibold underline underline-offset-4">
          معاينة الصفحة العامة
        </Link>
      </p>

      <section aria-labelledby="fx" className="space-y-4">
        <h2 id="fx" className="text-lg font-semibold text-primary">
          سعر صرف الدولار
        </h2>
        <p className="text-sm text-muted">
          المستعمل الآن: {fx ? <strong className="tabular-nums text-ink">{fmtNum(fx)} دينار</strong> : <strong className="text-ink">لا يوجد — التقارير بالدولار لا تدخل الحساب</strong>}
        </p>
        {ready && <FxForm />}
        {fxList.length > 0 && (
          <ul className="divide-y divide-line ies-card text-sm">
            {fxList.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 px-4 py-2">
                <span className="tabular-nums">
                  {fmtNum(r.rate)} — {r.effectiveOn}
                </span>
                <span className="text-muted">{r.source}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {ready && (
        <section aria-labelledby="add" className="space-y-4">
          <h2 id="add" className="text-lg font-semibold text-primary">
            إضافة سعر
          </h2>
          <div className="ies-card p-4 sm:p-6">
            <PriceReportForm materials={PRICE_KEYS} governorates={GOVERNORATES} />
          </div>
        </section>
      )}

      <section aria-labelledby="sum" className="space-y-4">
        <h2 id="sum" className="text-lg font-semibold text-primary">
          الملخص — {GOVERNORATE_AR[gov]}
        </h2>
        <GovernoratePicker current={gov} basePath="/admin/prices" />
        <PriceTable table={table} governorate={gov} cfg={cfg.data} detailed />
      </section>

      <section aria-labelledby="rep" className="space-y-4">
        <h2 id="rep" className="text-lg font-semibold text-primary">
          التقارير — {GOVERNORATE_AR[gov]}
        </h2>
        {reports.length ? (
          <ul className="divide-y divide-line ies-card text-sm" data-testid="price-reports">
            {reports.map((r) => (
              <li key={r.id} data-report={r.id} data-status={r.status} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0 space-y-1">
                  <p className={r.status === "rejected" ? "text-muted line-through" : "text-ink"}>
                    <strong>{MATERIAL_AR[r.material as keyof typeof MATERIAL_AR] ?? r.material}</strong> —{" "}
                    <span className="tabular-nums">
                      {fmtNum(r.amount)} {r.currency === "USD" ? "دولار" : "دينار"}
                    </span>{" "}
                    · <span className="tabular-nums">{r.reportedOn}</span>
                  </p>
                  <p className="text-xs text-muted">
                    {SOURCE_AR[r.source as PriceSource] ?? r.source}
                    {r.sourceName && ` (${r.sourceName})`} · أدخله {r.createdByName ?? "—"} في {fmtDateTime(r.createdAt)}
                  </p>
                  {r.status === "rejected" && (
                    <p className="text-xs text-danger">
                      مستبعد: {r.rejectReason} · {fmtDateTime(r.reviewedAt)}
                    </p>
                  )}
                </div>
                {r.status === "active" ? <RejectReport id={r.id} /> : <Badge tone="danger">مستبعد</Badge>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">لا توجد تقارير لهذه المحافظة.</p>
        )}
      </section>
    </div>
  );
}
