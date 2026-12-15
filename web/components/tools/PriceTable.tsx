import Link from "next/link";
import PriceStatusBadge from "@/components/tools/PriceStatus";
import TrendArrow from "@/components/tools/TrendArrow";
import { chip } from "@/components/ui/controls";
import { GOVERNORATES, PRICE_KEYS, type Governorate, type ToolConfig } from "@/config/tools";
import { GOVERNORATE_AR, MATERIAL_AR } from "@/lib/tools/shared/labels";
import { fmtIqd } from "@/lib/tools/shared/units";
import { PRICE_PENDING_MESSAGE, usableForCost, type SummaryTable } from "@/lib/tools/prices/engine";

/** اختيار المحافظة بروابط (يعمل بلا JavaScript) */
export function GovernoratePicker({ current, basePath }: { current: Governorate; basePath: string }) {
  return (
    <nav aria-label="المحافظة" className="-mx-4 overflow-x-auto px-4 pb-1">
      <ul className="flex gap-2">
        {GOVERNORATES.map((g) => (
          <li key={g}>
            <Link href={`${basePath}?gov=${g}`} aria-current={g === current ? "page" : undefined} className={chip(g === current, "pill")} scroll={false}>
              {GOVERNORATE_AR[g]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * جدول أسعار المواد لمحافظة: السعر الوسيط، الحالة، الاتجاه، آخر تحديث، عدد التقارير.
 * لا يُعرض أي رقم لسعر غير موجود أو أقدم من حد القِدم: يظهر «قيد التحديث».
 */
export default function PriceTable({ table, governorate, cfg, detailed = false }: { table: SummaryTable; governorate: Governorate; cfg: ToolConfig; detailed?: boolean }) {
  const row = table[governorate] ?? {};
  return (
    <div tabIndex={0} role="region" aria-label="جدول أسعار المواد" className="overflow-x-auto ies-card">
      <table className="w-full min-w-[40rem] text-sm" data-testid="price-table">
        <thead className="bg-ies-paper text-start text-xs text-muted">
          <tr>
            <th scope="col" className="px-4 py-3 text-start font-semibold">المادة</th>
            <th scope="col" className="px-4 py-3 text-start font-semibold">السعر (وسيط)</th>
            <th scope="col" className="px-4 py-3 text-start font-semibold">الحالة</th>
            <th scope="col" className="px-4 py-3 text-start font-semibold">الاتجاه</th>
            <th scope="col" className="px-4 py-3 text-start font-semibold">آخر تحديث</th>
            {detailed && <th scope="col" className="px-4 py-3 text-start font-semibold">التقارير / الموردون / المستبعد</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {PRICE_KEYS.map((k) => {
            const s = row[k];
            const unit = cfg.prices[k].unit;
            const usable = usableForCost(s);
            /** السعر الأقدم من حد القِدم لا يُعرض للعموم؛ الإدارة تراه مع شارة «قديم» */
            const shown = usable || (detailed && s?.value != null) ? s!.value! : null;
            return (
              <tr key={k} data-material={k}>
                <th scope="row" className="px-4 py-3 text-start font-medium text-ink">
                  {MATERIAL_AR[k]}
                  <span className="ms-1 text-xs font-normal text-muted">/ {unit}</span>
                </th>
                <td className="px-4 py-3 tabular-nums">{shown !== null ? <span className={usable ? "" : "text-muted line-through"}>{fmtIqd(shown)}</span> : <span className="text-muted">{PRICE_PENDING_MESSAGE}</span>}</td>
                <td className="px-4 py-3">
                  <PriceStatusBadge status={s?.status ?? "missing"} />
                </td>
                <td className="px-4 py-3">
                  <TrendArrow pct={usable ? s!.trendPct : null} />
                </td>
                <td className="px-4 py-3 tabular-nums text-muted">{s?.lastDate ?? "—"}</td>
                {detailed && (
                  <td className="px-4 py-3 tabular-nums text-muted">
                    {s?.reports ?? 0} / {s?.suppliers ?? 0} / {s?.outliers ?? 0}
                    {s?.skippedUsd ? <span className="ms-1 text-warn">({s.skippedUsd} بالدولار بلا سعر صرف)</span> : null}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
