import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { FileDown, FileSpreadsheet } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import Alert from "@/components/ui/Alert";
import { btn } from "@/components/ui/controls";
import PriceTable, { GovernoratePicker } from "@/components/tools/PriceTable";
import AccuracyBadge from "@/components/tools/AccuracyBadge";
import { getCurrentUser } from "@/lib/auth/session";
import { one } from "@/lib/market/params";
import { GOVERNORATES, type Governorate } from "@/config/tools";
import { latestFx, loadPriceTable, loadToolConfig, pricesPageAccess } from "@/lib/tools/server";
import { GOVERNORATE_AR } from "@/lib/tools/shared/labels";
import { fmtNum } from "@/lib/tools/shared/units";

/** مؤشر أسعار مواد البناء — مخفي من القوائم حتى موافقة المالك؛ قبلها يظهر للإدارة فقط كمعاينة */
export const metadata: Metadata = { title: "مؤشر أسعار مواد البناء | الأدوات الهندسية", robots: { index: false } };

export default function PricesPage({ searchParams }: PageProps<"/tools/prices">) {
  return (
    <>
      <PageHeader
        title="مؤشر أسعار مواد البناء"
        description="السعر الوسيط لكل مادة في كل محافظة من التقارير الحديثة، مع حالته واتجاهه وتاريخ آخر تحديث. السعر القديم لا يُعرض ويظهر «قيد التحديث»."
        crumbs={[{ label: "الأدوات الهندسية", href: "/tools" }, { label: "مؤشر الأسعار" }]}
      />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <Suspense fallback={<Loading />}>
          <Content searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  const access = await pricesPageAccess(user);
  if (!access.visible) notFound();
  const raw = one(await searchParams, "gov");
  const gov: Governorate = raw && (GOVERNORATES as string[]).includes(raw) ? (raw as Governorate) : "baghdad";
  const cfg = await loadToolConfig();
  const [{ table }, fx] = await Promise.all([loadPriceTable(cfg.data), latestFx()]);
  const pi = cfg.data.price_index;
  return (
    <div className="space-y-6">
      {access.preview && (
        <Alert tone="info" title="معاينة للإدارة">
          هذه الصفحة مخفية عن الزوار وغير موجودة في القوائم حتى تُفعَّل من «إعدادات الأدوات».
        </Alert>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AccuracyBadge cls="C" />
        {access.canExport && (
          <div className="flex flex-wrap gap-2">
            <a href={`/api/tools/prices/pdf?gov=${gov}`} className={btn.outline}>
              <FileDown aria-hidden className="size-4" /> النشرة PDF
            </a>
            <a href={`/api/tools/prices/xlsx`} className={btn.outline}>
              <FileSpreadsheet aria-hidden className="size-4" /> تصدير Excel
            </a>
          </div>
        )}
      </div>
      <GovernoratePicker current={gov} basePath="/tools/prices" />
      <h2 className="text-lg font-semibold text-heading">{GOVERNORATE_AR[gov]}</h2>
      <PriceTable table={table} governorate={gov} cfg={cfg.data} />
      <p className="text-xs leading-6 text-muted">
        السعر = الوسيط لآخر {pi.window_days} يوماً بعد استبعاد الشاذ. «موثّق»: {pi.verified_min_reports} تقارير أو أكثر منها {pi.verified_min_suppliers} مورد موثّق على الأقل. «استرشادي»: أقل من ذلك. السعر الأقدم من {pi.stale_days} يوماً يظهر «قيد التحديث». الاتجاه مقارنة بالـ{pi.trend_window_days} يوماً السابقة.
        {fx && ` التقارير بالدولار محوّلة بسعر ${fmtNum(fx.rate)} دينار (${fx.effectiveOn}).`}
      </p>
    </div>
  );
}
