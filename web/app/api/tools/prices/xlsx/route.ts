import { getCurrentUser } from "@/lib/auth/session";
import { GOVERNORATES, PRICE_KEYS } from "@/config/tools";
import { loadPriceTable, loadToolConfig, pricesPageAccess } from "@/lib/tools/server";
import { GOVERNORATE_AR, MATERIAL_AR } from "@/lib/tools/shared/labels";
import { PRICE_STATUS_AR, usableForCost } from "@/lib/tools/prices/engine";
import { addTableSheet, toolWorkbook, xlsxResponse } from "@/lib/tools/shared/export";
import { audit } from "@/lib/audit";

/** مؤشر الأسعار لكل المحافظات بصيغة Excel — لمن باقته تسمح بـ prices.export */
export async function GET() {
  const user = await getCurrentUser();
  const access = await pricesPageAccess(user);
  if (!access.visible) return new Response("غير موجود", { status: 404 });
  if (!user || !access.canExport) return new Response("هذه الميزة غير متاحة لحسابك", { status: 403 });
  const cfg = await loadToolConfig();
  const { table } = await loadPriceTable(cfg.data);
  const wb = toolWorkbook();
  addTableSheet(wb, "مؤشر الأسعار", {
    title: "مؤشر أسعار مواد البناء — كل المحافظات",
    note: `السعر الوسيط بالدينار. الخلية الفارغة = قيد التحديث. إصدار الإعدادات ${cfg.version}.`,
    head: ["المحافظة", "المادة", "الوحدة", "السعر", "الحالة", "آخر تحديث", "التقارير", "الاتجاه %"],
    widths: [14, 24, 12, 14, 12, 14, 10, 12],
    rows: GOVERNORATES.flatMap((g) =>
      PRICE_KEYS.map((k) => {
        const s = table[g]?.[k];
        const ok = usableForCost(s);
        return [GOVERNORATE_AR[g], MATERIAL_AR[k], cfg.data.prices[k].unit, ok ? Math.round(s!.value!) : null, PRICE_STATUS_AR[s?.status ?? "missing"], s?.lastDate ?? null, s?.reports ?? 0, ok ? s!.trendPct : null];
      }),
    ),
  });
  await audit(user.id, "tools.prices_xlsx_downloaded", "price_index", "all");
  return xlsxResponse(wb, "ies-prices");
}
