import { fmtNum } from "@/lib/tools/shared/units";

/** اتجاه السعر عن الأسبوعين السابقين؛ لا يُعرض إذا لا توجد مقارنة */
export default function TrendArrow({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="text-muted">—</span>;
  const dir = pct > 0 ? "up" : pct < 0 ? "down" : "flat";
  const label = dir === "up" ? "ارتفاع" : dir === "down" ? "انخفاض" : "ثابت";
  return (
    <span className={`whitespace-nowrap tabular-nums ${dir === "up" ? "text-danger" : dir === "down" ? "text-ok" : "text-muted"}`} title={`${label} عن الأسبوعين السابقين`}>
      <span aria-hidden>{dir === "up" ? "▲" : dir === "down" ? "▼" : "■"}</span> {label} {dir !== "flat" && `${fmtNum(Math.abs(pct))}%`}
    </span>
  );
}
