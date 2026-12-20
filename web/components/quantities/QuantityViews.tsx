"use client";

import { bandRect, centroid, area } from "@/lib/quantities/geom";
import { columnNo, openingNo, wallNo } from "@/lib/quantities/engine/walls";
import { roomNo } from "@/lib/quantities/engine/rooms";
import { srcLabels, type BoqItem, type Cell, type Line, type QModel, type QResult, type Src, type Table } from "@/lib/quantities/model";
import { wallRoomLinks } from "@/lib/quantities/engine/adjacency";
import type { QConfig } from "@/config/quantities";

/**
 * عناصر عرض نتائج «حصر الكميات من المخطط»: المسقط الملوّن، جداول الأقسام، بنود الحصر بمعادلاتها، وجدول الكميات.
 * (مأخوذة من صفحة الاختبار PlanDemo مع إظهار المعادلة في عمود مستقل وتلوين الجدران حسب نوعها.)
 */

export function srcTone(src: Src | undefined, conf: number | null | undefined, low: number) {
  if (src === "default") return "bg-warn-soft text-warn";
  if (src === "plan" && conf !== null && conf !== undefined && conf < low) return "bg-warn-soft text-warn ring-1 ring-warn/30";
  if (src === "plan-table") return "text-secondary-ink";
  return "text-ink";
}

export function SrcTag({ src, conf, low }: { src: Src; conf: number | null; low: number }) {
  const lowConf = src === "plan" && conf !== null && conf < low;
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-sm px-1.5 py-0.5 text-xs font-medium ${src === "default" || lowConf ? "bg-warn-soft text-warn" : src === "user" ? "bg-ok-soft text-ok" : "bg-accent-soft text-secondary-ink"}`}
    >
      {srcLabels[src]}
    </span>
  );
}

function CellView({ c, low, plain }: { c: Cell; low: number; plain?: boolean }) {
  if (typeof c === "object" && c !== null && plain) return <>{c.v}</>;
  if (typeof c === "object" && c !== null) {
    return (
      <span className={`rounded-sm px-1 ${srcTone(c.src, c.conf, low)}`} title={c.src ? srcLabels[c.src] : undefined}>
        {c.v}
      </span>
    );
  }
  return <>{c}</>;
}

/** plain: عرض الأرقام وحدها بلا وسوم المصدر ونسب الثقة (شاشة النتائج والتقرير) */
export function TableView({ t, low, plain }: { t: Table; low: number; plain?: boolean }) {
  if (!t.rows.length) return null;
  return (
    <div tabIndex={0} role="region" aria-label={t.title} className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <caption className="mb-2 text-start text-sm font-bold text-primary">{t.title}</caption>
        <thead>
          <tr className="border-b border-line bg-surface text-xs text-muted">
            {t.columns.map((c) => (
              <th key={c.key} className="px-2 py-2 text-start font-semibold">
                {c.label}
                {c.unit && <span className="font-normal"> ({c.unit})</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.rows.map((r, i) => (
            <tr key={i} className="border-b border-line/70">
              {t.columns.map((c) => (
                <td key={c.key} className="px-2 py-1.5 tabular-nums">
                  <CellView c={r[c.key] ?? "—"} low={low} plain={plain} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** بنود الحصر: البند، الوحدة، الكمية، المعادلة المستخدمة */
export function LinesView({ lines, low, plain }: { lines: Line[]; low: number; plain?: boolean }) {
  if (!lines.length) return null;
  if (plain) return <PlainLines lines={lines} />;
  return (
    <div tabIndex={0} role="region" aria-label="بنود الحصر ومعادلاتها" className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="border-b border-line bg-surface text-xs text-muted">
            <th className="px-2 py-2 text-start font-semibold">البند</th>
            <th className="px-2 py-2 text-start font-semibold">الوحدة</th>
            <th className="px-2 py-2 text-start font-semibold">الصافي</th>
            <th className="px-2 py-2 text-start font-semibold">الهدر</th>
            <th className="px-2 py-2 text-start font-semibold">الكمية</th>
            <th className="w-[42%] px-2 py-2 text-start font-semibold">المعادلة المستخدمة</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.key} className={`border-b border-line/70 align-top ${l.estimate ? "bg-warn-soft/40" : ""}`}>
              <td className="px-2 py-1.5 font-medium text-ink">
                {l.title}
                {l.estimate && <span className="ms-2 rounded-sm bg-warn-soft px-1.5 text-xs text-warn">تقدير أولي</span>}
                {l.note && <p className="text-xs font-normal text-warn">{l.note}</p>}
                <p className="mt-0.5">
                  <SrcTag src={l.src} conf={l.conf} low={low} />
                </p>
              </td>
              <td className="px-2 py-1.5">{l.unit}</td>
              <td className="px-2 py-1.5 tabular-nums">{l.net}</td>
              <td className="px-2 py-1.5 tabular-nums">{l.wastePct ? `${l.wastePct}%` : "—"}</td>
              <td className={`px-2 py-1.5 font-bold tabular-nums ${srcTone(l.src, l.conf, low)}`}>{l.qty}</td>
              <td className="px-2 py-1.5 text-xs leading-6 text-muted">
                {l.formula}
                {l.refs.length > 0 && <span className="block">العناصر: {l.refs.join("، ")}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** بنود القسم بشكل مبسّط: البند، الوحدة، الكمية، والهدر إن وُجد؛ طريقة الحساب مخفية تُفتح عند الطلب */
function PlainLines({ lines }: { lines: Line[] }) {
  return (
    <div tabIndex={0} role="region" aria-label="بنود القسم" className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="border-b border-line bg-surface text-xs text-muted">
            <th className="px-2 py-2 text-start font-semibold">البند</th>
            <th className="px-2 py-2 text-start font-semibold">الكمية</th>
            <th className="px-2 py-2 text-start font-semibold">الوحدة</th>
            <th className="px-2 py-2 text-start font-semibold">الهدر</th>
            <th className="px-2 py-2 text-start font-semibold">طريقة الحساب</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.key} className="border-b border-line/70 align-top">
              <td className="px-2 py-1.5 font-medium text-ink">{l.title}</td>
              <td className="px-2 py-1.5 font-bold tabular-nums text-ink">{l.qty}</td>
              <td className="px-2 py-1.5">{l.unit}</td>
              <td className="px-2 py-1.5 tabular-nums">{l.wastePct ? `${l.wastePct}%` : "—"}</td>
              <td className="px-2 py-1.5 text-xs">
                <details>
                  <summary className="cursor-pointer text-primary">عرض</summary>
                  <p className="mt-1 leading-6 text-muted" dir="auto">
                    {l.formula}
                  </p>
                </details>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** جدول الكميات الموحّد مع مجموع كل وحدة */
export function BoqView({ boq, low, plain }: { boq: BoqItem[]; low: number; plain?: boolean }) {
  const totals = new Map<string, number>();
  for (const b of boq) totals.set(b.unit, (totals.get(b.unit) ?? 0) + b.qty);
  return (
    <div tabIndex={0} role="region" aria-label="جدول الكميات الموحّد" className="overflow-x-auto">
      <table className="w-full min-w-[600px] text-sm">
        <thead>
          <tr className="border-b border-line bg-surface text-xs text-muted">
            <th className="px-2 py-2 text-start font-semibold">التسلسل</th>
            <th className="px-2 py-2 text-start font-semibold">البند</th>
            <th className="px-2 py-2 text-start font-semibold">الوحدة</th>
            <th className="px-2 py-2 text-start font-semibold">الكمية</th>
            {!plain && <th className="px-2 py-2 text-start font-semibold">المصدر</th>}
          </tr>
        </thead>
        <tbody>
          {boq.map((b) => (
            <tr key={b.no + b.description} className="border-b border-line/70">
              <td className="px-2 py-1.5 tabular-nums" dir="ltr">
                {b.no}
              </td>
              <td className="px-2 py-1.5">
                {b.description}
                {b.note && <span className="ms-2 text-xs text-warn">{b.note}</span>}
              </td>
              <td className="px-2 py-1.5">{b.unit}</td>
              <td className={`px-2 py-1.5 font-bold tabular-nums ${plain ? "text-ink" : srcTone(b.src, b.conf, low)}`}>{b.qty}</td>
              {!plain && (
                <td className="px-2 py-1.5">
                  <SrcTag src={b.src} conf={b.conf} low={low} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ROOM_FILLS = ["#E8F0FB", "#FBEFE3", "#E6F4EA", "#F3E8F8", "#FFF6D6", "#E3F4F6", "#F8E6E6", "#EDEDED"];

/** المسقط: الجدران الخارجية بلون والداخلية بلون، والغرف ملوّنة بمساحاتها، والفتحات. النقر على جدار يختاره */
/** clean: عرض نظيف للزبون — أسماء الغرف ومساحاتها فقط بلا أرقام الجدران والفتحات */
export function PlanSvg({ m, cfg, selected, onSelect, clean }: { m: QModel; cfg?: QConfig; selected?: string | null; onSelect?: (id: string | null) => void; clean?: boolean }) {
  // الربط البصري: الغرفة المختارة تُبرز مع جدرانها، والجدار المختار تُبرز معه الغرف التي يحدّها
  const linked = new Set<string>();
  if (cfg && selected) {
    for (const l of wallRoomLinks(m, cfg)) {
      if (l.roomId === selected) linked.add(l.wallId);
      else if (l.wallId === selected) linked.add(l.roomId);
    }
  }
  const pts = [...(m.footprint?.polygon ?? []), ...m.walls.flatMap((w) => [w.a, w.b])];
  if (!pts.length) return <p className="text-sm text-muted">لا توجد عناصر لعرضها.</p>;
  const pad = 0.8;
  const x0 = Math.min(...pts.map((p) => p.x)) - pad;
  const x1 = Math.max(...pts.map((p) => p.x)) + pad;
  const y0 = Math.min(...pts.map((p) => p.y)) - pad;
  const y1 = Math.max(...pts.map((p) => p.y)) + pad;
  const path = (poly: { x: number; y: number }[]) => poly.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join(" ") + "Z";
  const MIN_W = 640;
  const fs = Math.max(0.28, (14 * (x1 - x0)) / MIN_W);
  return (
    <div tabIndex={0} role="region" aria-label="مسقط المخطط المستخرج" className="overflow-x-auto">
      <svg viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`} className="h-auto max-h-[78vh] w-full min-w-[640px]" role="img" aria-label="مسقط المخطط مع أرقام الجدران والغرف">
        {m.footprint && <path d={path(m.footprint.polygon)} fill="none" stroke="#B3261E" strokeWidth={0.03} strokeDasharray="0.15 0.1" />}
        {m.rooms.map((r, i) => {
          const c = centroid(r.polygon);
          return (
            <g key={r.id}>
              <path
                d={path(r.polygon)}
                fill={selected === r.id ? "#F3E3BC" : linked.has(r.id) ? "#FBF3DF" : ROOM_FILLS[i % ROOM_FILLS.length]}
                stroke={selected === r.id ? "#C6A45C" : "#9AA4B2"}
                strokeWidth={selected === r.id ? 0.08 : 0.02}
                onClick={onSelect ? () => onSelect(selected === r.id ? null : r.id) : undefined}
                className={onSelect ? "cursor-pointer" : undefined}
              />
              {clean ? (
                <>
                  <text x={c.x} y={c.y} fontSize={fs * 1.05} textAnchor="middle" className="pointer-events-none fill-ink font-bold">
                    {r.name}
                  </text>
                  <text x={c.x} y={c.y + fs * 1.3} fontSize={fs * 0.95} textAnchor="middle" className="pointer-events-none fill-primary font-semibold">
                    {area(r.polygon).toFixed(1)} م²
                  </text>
                </>
              ) : (
                <>
                  <text x={c.x} y={c.y} fontSize={fs * 1.1} textAnchor="middle" className="pointer-events-none fill-primary font-bold">
                    {roomNo(i)} · {area(r.polygon).toFixed(1)} م²
                  </text>
                  <text x={c.x} y={c.y + fs * 1.3} fontSize={fs * 0.9} textAnchor="middle" className="pointer-events-none fill-muted">
                    {r.name}
                  </text>
                </>
              )}
            </g>
          );
        })}
        {m.walls.map((w, i) => {
          const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
          const k = (w.t.v / 2 + 0.3) / L;
          const lx = w.a.x + (w.b.x - w.a.x) / 4 + (w.b.y - w.a.y) * k;
          const ly = w.a.y + (w.b.y - w.a.y) / 4 - (w.b.x - w.a.x) * k;
          const sel = selected === w.id || linked.has(w.id);
          const color = sel ? "#C6A45C" : w.kind.v === "external" ? "#B3261E" : "#1E5AA8";
          return (
            <g key={w.id} onClick={onSelect ? () => onSelect(selected === w.id ? null : w.id) : undefined} className={onSelect ? "cursor-pointer" : undefined}>
              <path d={path(bandRect(w.a, w.b, Math.max(w.t.v, 0.05)))} fill={color} fillOpacity={0.9} />
              {!clean && (
                <text x={lx} y={ly + fs / 3} fontSize={fs * 0.85} textAnchor="middle" className="fill-ink font-bold">
                  {wallNo(i)}
                </text>
              )}
            </g>
          );
        })}
        {m.columns.map((c, i) => (
          <g key={c.id}>
            <rect x={c.c.x - c.w.v / 2} y={c.c.y - c.d.v / 2} width={c.w.v} height={c.d.v} className="fill-ink" />
            <text x={c.c.x} y={c.c.y + c.d.v / 2 + fs} fontSize={fs * 0.8} textAnchor="middle" className="fill-muted">
              {columnNo(i)}
            </text>
          </g>
        ))}
        {m.openings.map((o, i) => {
          const w = m.walls.find((x) => x.id === o.wallId);
          if (!w) return null;
          const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
          const ux = (w.b.x - w.a.x) / L;
          const uy = (w.b.y - w.a.y) / L;
          const a = { x: w.a.x + ux * (o.at - o.width.v / 2), y: w.a.y + uy * (o.at - o.width.v / 2) };
          const b = { x: w.a.x + ux * (o.at + o.width.v / 2), y: w.a.y + uy * (o.at + o.width.v / 2) };
          const c = { x: w.a.x + ux * o.at, y: w.a.y + uy * o.at };
          return (
            <g key={o.id}>
              <path d={path(bandRect(a, b, w.t.v * 1.08))} fill="#fff" stroke={o.type === "window" ? "#1E5AA8" : "#2E7D32"} strokeWidth={0.04} />
              {!clean && (
                <text x={c.x - uy * 0.45} y={c.y + ux * 0.45} fontSize={fs * 0.75} textAnchor="middle" fill={o.type === "window" ? "#1E5AA8" : "#2E7D32"}>
                  {openingNo(i)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * بطاقة العنصر المختار على المخطط: كل قياساته وكمياته من جداول النتائج نفسها (لا حساب منفصل)،
 * ومعادلات البنود التي يدخل فيها العنصر برقمه.
 */
export function SelectionCard({ m, result, id, onClose }: { m: QModel; result: QResult; id: string; onClose: () => void }) {
  const wi = m.walls.findIndex((w) => w.id === id);
  const ri = m.rooms.findIndex((r) => r.id === id);
  if (wi < 0 && ri < 0) return null;
  const no = wi >= 0 ? wallNo(wi) : roomNo(ri);
  const tableKey = wi >= 0 ? "walls" : "rooms";
  const table = result.sections.flatMap((s) => s.tables).find((t) => t.key === tableKey);
  const row = table?.rows.find((r) => {
    const c = r.no;
    return (typeof c === "object" && c !== null ? c.v : c) === no;
  });
  const lines = result.sections.flatMap((s) => s.lines).filter((l) => l.refs.includes(no));
  const text = (c: Cell | undefined) => (c === undefined ? "—" : typeof c === "object" && c !== null ? String(c.v) : String(c));
  return (
    <div className="mt-3 rounded-md border border-line bg-white p-3 text-sm" role="region" aria-label={`بيانات ${no}`}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="font-bold text-heading">
          {wi >= 0 ? `الجدار ${no}` : `الغرفة ${no} — ${m.rooms[ri].name}`}
        </p>
        <button type="button" onClick={onClose} className="text-xs text-muted hover:text-ink">
          إغلاق
        </button>
      </div>
      {table && row && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
          {table.columns
            .filter((c) => c.key !== "no")
            .map((c) => (
              <div key={c.key} className="min-w-0">
                <dt className="text-[11px] text-muted">
                  {c.label}
                  {c.unit ? ` (${c.unit})` : ""}
                </dt>
                <dd className="truncate font-semibold tabular-nums text-ink" title={text(row[c.key])}>
                  {text(row[c.key])}
                </dd>
              </div>
            ))}
        </dl>
      )}
      {lines.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs font-semibold text-primary">البنود التي يدخل فيها {no} ومعادلاتها ({lines.length})</summary>
          <ul className="mt-1 space-y-1 text-xs">
            {lines.map((l) => (
              <li key={l.key} className="rounded-sm bg-surface p-2">
                <b>{l.title}</b>: {l.qty} {l.unit}
                <span className="mt-0.5 block break-words text-muted" dir="auto">
                  {l.formula}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
