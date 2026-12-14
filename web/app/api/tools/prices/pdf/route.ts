import { getCurrentUser } from "@/lib/auth/session";
import { GOVERNORATES, PRICE_KEYS, type Governorate } from "@/config/tools";
import { latestFx, loadPriceTable, loadToolConfig, pricesPageAccess } from "@/lib/tools/server";
import { GOVERNORATE_AR, MATERIAL_AR } from "@/lib/tools/shared/labels";
import { PRICE_PENDING_MESSAGE, PRICE_STATUS_AR, usableForCost } from "@/lib/tools/prices/engine";
import { accuracyLabel } from "@/lib/tools/shared/accuracy";
import { pdfResponse, renderToolDocument } from "@/lib/tools/shared/export";
import { audit } from "@/lib/audit";

/** نشرة أسعار محافظة بصيغة PDF — لمن باقته تسمح بـ prices.export (والصفحة ظاهرة له) */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  const access = await pricesPageAccess(user);
  if (!access.visible) return new Response("غير موجود", { status: 404 });
  if (!user || !access.canExport) return new Response("هذه الميزة غير متاحة لحسابك", { status: 403 });
  const raw = new URL(request.url).searchParams.get("gov") ?? "";
  const gov: Governorate = (GOVERNORATES as string[]).includes(raw) ? (raw as Governorate) : "baghdad";
  const cfg = await loadToolConfig();
  const [{ table }, fx] = await Promise.all([loadPriceTable(cfg.data), latestFx()]);
  const row = table[gov] ?? {};
  const html = await renderToolDocument({
    title: `نشرة أسعار مواد البناء — ${GOVERNORATE_AR[gov]}`,
    subtitle: "السعر الوسيط من تقارير مؤشر الأسعار",
    badge: accuracyLabel("C"),
    meta: [
      ["المحافظة", GOVERNORATE_AR[gov]],
      ["سعر الصرف", fx ? `${fx.rate} دينار (${fx.effectiveOn})` : "—"],
      ["إصدار الإعدادات", String(cfg.version)],
    ],
    sections: [
      {
        title: "الأسعار",
        note: `السعر الأقدم من ${cfg.data.price_index.stale_days} يوماً لا يُعرض.`,
        table: {
          head: ["المادة", "الوحدة", "السعر (دينار)", "الحالة", "آخر تحديث", "التقارير"],
          numeric: [2, 5],
          rows: PRICE_KEYS.map((k) => {
            const s = row[k];
            return [MATERIAL_AR[k], cfg.data.prices[k].unit, usableForCost(s) ? Math.round(s!.value!) : PRICE_PENDING_MESSAGE, PRICE_STATUS_AR[s?.status ?? "missing"], s?.lastDate ?? "—", s?.reports ?? 0];
          }),
        },
      },
    ],
  });
  await audit(user.id, "tools.prices_pdf_downloaded", "price_index", gov);
  return pdfResponse(html, `ies-prices-${gov}`, `نشرة أسعار ${GOVERNORATE_AR[gov]}`);
}
