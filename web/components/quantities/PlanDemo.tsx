"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, RotateCcw } from "lucide-react";
import { configGroupTitles, resolveConfig, type ConfigGroup, type ConfigOverrides, type Param } from "@/config/quantities";
import { computeQuantities } from "@/lib/quantities/engine";
import { wallNo, openingNo, columnNo } from "@/lib/quantities/engine/walls";
import { roomNo } from "@/lib/quantities/engine/rooms";
import { sampleModel } from "@/lib/quantities/sample";
import { bandRect, centroid } from "@/lib/quantities/geom";
import { srcLabels, type Cell, type Line, type QModel, type Src, type Table, type V } from "@/lib/quantities/model";
import { btn, inputClass } from "@/components/ui/controls";

const user = <T,>(v: T): V<T> => ({ v, src: "user", conf: null });

/** لون المصدر: الافتراضي والثقة المنخفضة بلون التنبيه */
function srcTone(src: Src | undefined, conf: number | null | undefined, low: number) {
  if (src === "default") return "bg-warn-soft text-warn";
  if (src === "plan" && conf !== null && conf !== undefined && conf < low) return "bg-warn-soft text-warn ring-1 ring-warn/30";
  if (src === "plan-table") return "text-secondary-ink";
  return "text-ink";
}
function SrcTag({ src, conf, low }: { src: Src; conf: number | null; low: number }) {
  const lowConf = src === "plan" && conf !== null && conf < low;
  return (
    <span className={`inline-flex whitespace-nowrap rounded-sm px-1.5 py-0.5 text-xs font-medium ${src === "default" || lowConf ? "bg-warn-soft text-warn" : src === "user" ? "bg-ok-soft text-ok" : "bg-accent-soft text-secondary-ink"}`}>
      {srcLabels[src]}
      {conf !== null && ` · ثقة ${Math.round(conf * 100)}%`}
    </span>
  );
}

function CellView({ c, low }: { c: Cell; low: number }) {
  if (typeof c === "object" && c !== null) {
    return (
      <span className={`rounded-sm px-1 ${srcTone(c.src, c.conf, low)}`} title={c.src ? srcLabels[c.src] + (c.conf != null ? ` · ثقة ${Math.round(c.conf * 100)}%` : "") : undefined}>
        {c.v}
      </span>
    );
  }
  return <>{c}</>;
}

function TableView({ t, low }: { t: Table; low: number }) {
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
                  <CellView c={r[c.key] ?? "—"} low={low} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LinesView({ lines, low }: { lines: Line[]; low: number }) {
  if (!lines.length) return null;
  return (
    <div tabIndex={0} role="region" aria-label="جدول بنود الحصر التفصيلية" className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-line bg-surface text-xs text-muted">
            <th className="px-2 py-2 text-start font-semibold">البند</th>
            <th className="px-2 py-2 text-start font-semibold">الصافي</th>
            <th className="px-2 py-2 text-start font-semibold">الهدر</th>
            <th className="px-2 py-2 text-start font-semibold">الكمية</th>
            <th className="px-2 py-2 text-start font-semibold">الوحدة</th>
            <th className="px-2 py-2 text-start font-semibold">المصدر</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.key} className="border-b border-line/70 align-top">
              <td className="px-2 py-1.5">
                <details>
                  <summary className="cursor-pointer font-medium text-ink">
                    {l.title}
                    {l.estimate && <span className="ms-2 rounded-sm bg-warn-soft px-1.5 text-xs text-warn">تقدير أولي</span>}
                  </summary>
                  <p dir="rtl" className="mt-1 text-xs leading-6 text-muted">
                    {l.formula}
                  </p>
                  {l.refs.length > 0 && <p className="text-xs text-muted">العناصر: {l.refs.join("، ")}</p>}
                  {l.note && <p className="text-xs text-warn">{l.note}</p>}
                </details>
              </td>
              <td className="px-2 py-1.5 tabular-nums">{l.net}</td>
              <td className="px-2 py-1.5 tabular-nums">{l.wastePct ? `${l.wastePct}%` : "—"}</td>
              <td className={`px-2 py-1.5 font-bold tabular-nums ${srcTone(l.src, l.conf, low)}`}>{l.qty}</td>
              <td className="px-2 py-1.5">{l.unit}</td>
              <td className="px-2 py-1.5">
                <SrcTag src={l.src} conf={l.conf} low={low} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlanSvg({ m }: { m: QModel }) {
  const pts = [...(m.footprint?.polygon ?? []), ...m.walls.flatMap((w) => [w.a, w.b])];
  if (!pts.length) return null;
  const pad = 0.8;
  const x0 = Math.min(...pts.map((p) => p.x)) - pad;
  const x1 = Math.max(...pts.map((p) => p.x)) + pad;
  const y0 = Math.min(...pts.map((p) => p.y)) - pad;
  const y1 = Math.max(...pts.map((p) => p.y)) + pad;
  const Y = (y: number) => y0 + y1 - y; // محور y للأعلى كما في المخطط
  const path = (poly: { x: number; y: number }[]) => poly.map((p, i) => `${i ? "L" : "M"}${p.x} ${Y(p.y)}`).join(" ") + "Z";
  // الرسم بعرض 720px على الأقل (يُمرَّر أفقياً على الجوال)، والتسميات بحجم يجعل أصغرها (0.8×) ≥ 12px معروضاً
  const MIN_W = 720;
  const fs = Math.max(0.28, (15.5 * (x1 - x0)) / MIN_W);
  return (
    <div tabIndex={0} role="region" aria-label="مسقط النموذج" className="overflow-x-auto">
    <svg viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`} className="h-auto w-full min-w-[720px]" role="img" aria-label="مسقط النموذج مع أرقام العناصر">
      {m.rooms.map((r, i) => {
        const c = centroid(r.polygon);
        return (
          <g key={r.id}>
            <path d={path(r.polygon)} className={r.wet.v ? "fill-accent-soft" : "fill-surface"} />
            <text x={c.x} y={Y(c.y)} fontSize={fs * 1.3} textAnchor="middle" className="fill-primary font-bold">
              {roomNo(i)}
            </text>
            <text x={c.x} y={Y(c.y) + fs * 1.4} fontSize={fs} textAnchor="middle" className="fill-muted">
              {r.name}
            </text>
          </g>
        );
      })}
      {m.walls.map((w, i) => {
        const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
        // رقم الجدار على الجهة المقابلة لأرقام الفتحات، عند ربع الطول حتى لا يتداخل مع فتحة في المنتصف
        const k = (w.t.v / 2 + 0.3) / L;
        const lx = w.a.x + (w.b.x - w.a.x) / 4 + (w.b.y - w.a.y) * k;
        const ly = w.a.y + (w.b.y - w.a.y) / 4 - (w.b.x - w.a.x) * k;
        return (
          <g key={w.id}>
            <path d={path(bandRect(w.a, w.b, w.t.v))} className={w.underBeam.v ? "fill-primary" : "fill-secondary"} fillOpacity={0.9} />
            <text x={lx} y={Y(ly) + fs / 3} fontSize={fs} textAnchor="middle" className="fill-ink font-bold">
              {wallNo(i)}
            </text>
          </g>
        );
      })}
      {m.columns.map((c, i) => (
        <g key={c.id}>
          <rect x={c.c.x - c.w.v / 2} y={Y(c.c.y) - c.d.v / 2} width={c.w.v} height={c.d.v} className="fill-ink" />
          <text x={c.c.x - c.w.v / 2 - fs * 0.7} y={Y(c.c.y) + c.d.v / 2 + fs * 0.9} fontSize={fs * 0.8} textAnchor="middle" className="fill-muted">
            {columnNo(i)}
          </text>
        </g>
      ))}
      {m.openings.map((o, i) => {
        const w = m.walls.find((x) => x.id === o.wallId);
        if (!w) return null;
        const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
        const ux = (w.b.x - w.a.x) / L;
        const uy = (w.b.y - w.a.y) / L;
        const a = { x: w.a.x + ux * (o.at - o.width.v / 2), y: w.a.y + uy * (o.at - o.width.v / 2) };
        const b = { x: w.a.x + ux * (o.at + o.width.v / 2), y: w.a.y + uy * (o.at + o.width.v / 2) };
        const c = { x: w.a.x + ux * o.at, y: w.a.y + uy * o.at };
        return (
          <g key={o.id}>
            <path d={path(bandRect(a, b, w.t.v * 1.05))} className={o.type === "window" ? "fill-white stroke-secondary" : "fill-white stroke-ok"} strokeWidth={0.04} />
            <text x={c.x - uy * 0.45} y={Y(c.y + ux * 0.45)} fontSize={fs * 0.85} textAnchor="middle" className={o.type === "window" ? "fill-secondary-ink" : "fill-ok"}>
              {openingNo(i)}
            </text>
          </g>
        );
      })}
    </svg>
    </div>
  );
}

function NumField({ label, value, unit, src, conf, low, onChange, step = 0.01 }: { label: string; value: number; unit: string; src: Src; conf?: number | null; low: number; onChange: (v: number) => void; step?: number }) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between gap-2 text-xs font-semibold text-ink">
        <span>
          {label} <span className="font-normal text-muted">({unit})</span>
        </span>
        <SrcTag src={src} conf={conf ?? null} low={low} />
      </span>
      <input
        type="number"
        dir="ltr"
        step={step}
        value={value}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange(v);
        }}
        className={`${inputClass()} ${src === "default" ? "!border-warn/50 !bg-warn-soft/60" : ""}`}
      />
    </label>
  );
}

const CONFIG_KNOBS: [ConfigGroup, string][] = [
  ["openings", "deductMinArea"],
  ["brick", "waste"],
  ["tiles", "waste"],
  ["mortar", "sand"],
  ["plaster", "includeReveals"],
  ["rebar", "slab"],
];

export default function PlanDemo() {
  const [overrides, setOverrides] = useState<ConfigOverrides>({});
  const cfg = useMemo(() => resolveConfig(overrides), [overrides]);
  const [m, setM] = useState<QModel>(() => sampleModel(resolveConfig({})));
  const result = useMemo(() => computeQuantities(m, cfg), [m, cfg]);
  const low = cfg.general.lowConfidence.value;

  const setFloor = (k: keyof QModel["floor"], v: number) => setM((x) => ({ ...x, floor: { ...x.floor, [k]: user(v) } }));
  const setWall = (id: string, patch: Partial<QModel["walls"][number]>) => setM((x) => ({ ...x, walls: x.walls.map((w) => (w.id === id ? { ...w, ...patch } : w)) }));
  const setOpening = (id: string, patch: Partial<QModel["openings"][number]>) => setM((x) => ({ ...x, openings: x.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)) }));
  const setCfg = (g: ConfigGroup, k: string, v: number) => setOverrides((o) => ({ ...o, [g]: { ...(o[g] ?? {}), [k]: v } }));

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-5 py-8 sm:px-6">
      <div role="note" className="flex gap-3 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
        <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0" />
        <p>
          هذه صفحة اختبار للمرحلة 0: لا رفع مخططات ولا حفظ. القيم الملوّنة بلون التنبيه افتراضية أو مستخرجة بثقة أقل من {Math.round(low * 100)}%، وتحتاج تأكيداً. أي قيمة تعدّلها تصبح «أدخلها المستخدم».
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="ies-card p-4" aria-labelledby="plan-title">
          <h2 id="plan-title" className="mb-3 text-base font-semibold text-heading">
            المسقط والترقيم المرجعي
          </h2>
          <PlanSvg m={m} />
          <p className="mt-2 text-xs text-muted">ج = جدار (الداكن تحت جسر) · ف = فتحة (أخضر باب، أزرق شباك) · ع = عمود · غ = غرفة</p>
        </section>

        <section className="ies-card space-y-4 p-4" aria-labelledby="inputs-title">
          <div className="flex items-center justify-between">
            <h2 id="inputs-title" className="text-base font-semibold text-heading">
              معلومات المشروع
            </h2>
            <button
              type="button"
              className={btn.ghost}
              onClick={() => {
                setOverrides({});
                setM(sampleModel(resolveConfig({})));
              }}
            >
              <RotateCcw aria-hidden className="size-4" /> إعادة النموذج
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="ارتفاع الطابق" unit="م" value={m.floor.height.v} src={m.floor.height.src} low={low} onChange={(v) => setFloor("height", v)} />
            <NumField label="سمك السقف" unit="م" value={m.floor.slab.v} src={m.floor.slab.src} low={low} onChange={(v) => setFloor("slab", v)} />
            <NumField label="عمق الجسر" unit="م" value={m.floor.beamDepth.v} src={m.floor.beamDepth.src} low={low} onChange={(v) => setFloor("beamDepth", v)} />
            <NumField label="عمق الحفر" unit="م" value={m.foundations.depth.v} src={m.foundations.depth.src} low={low} onChange={(v) => setM((x) => ({ ...x, foundations: { ...x.foundations, depth: user(v) } }))} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={m.readyMix.v} onChange={(e) => setM((x) => ({ ...x, readyMix: user(e.target.checked) }))} className="size-4 accent-primary" />
            خرسانة جاهزة (تُعرض بالمتر المكعب فقط بلا تحليل مواد)
          </label>
          <h3 className="pt-2 text-sm font-semibold text-heading">إعدادات قابلة للتعديل (من ملف الإعدادات)</h3>
          <div className="grid grid-cols-2 gap-3">
            {CONFIG_KNOBS.map(([g, k]) => {
              const p = (cfg[g] as Record<string, Param>)[k];
              return (
                <label key={`${g}.${k}`} className="block">
                  <span className="mb-1 block text-xs font-semibold text-ink">
                    {p.label} <span className="font-normal text-muted">({p.unit} · {configGroupTitles[g]})</span>
                    {p.origin === "proposed" && <span className="ms-1 rounded-sm bg-warn-soft px-1 text-xs text-warn">مقترحة</span>}
                  </span>
                  <input type="number" dir="ltr" step="any" min={p.min} max={p.max} value={p.value} onChange={(e) => setCfg(g, k, Number(e.target.value))} className={inputClass()} />
                </label>
              );
            })}
          </div>
        </section>
      </div>

      <section className="ies-card space-y-3 p-4" aria-labelledby="walls-edit">
        <h2 id="walls-edit" className="text-base font-semibold text-heading">
          تصحيح الجدران والفتحات
        </h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {m.walls.map((w, i) => (
            <div key={w.id} className="rounded-sm border border-line p-3">
              <p className="mb-2 flex items-center justify-between text-sm font-bold text-ink">
                {wallNo(i)} · {w.kind.v === "external" ? "خارجي" : "داخلي"}
                <SrcTag src={w.geo.src} conf={w.geo.conf ?? null} low={low} />
              </p>
              <div className="grid grid-cols-2 gap-2">
                <NumField label="السماكة" unit="م" value={w.t.v} src={w.t.src} conf={w.t.conf} low={low} onChange={(v) => setWall(w.id, { t: user(v) })} />
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-ink">المادة</span>
                  <select value={w.material.v} onChange={(e) => setWall(w.id, { material: user(e.target.value as "brick" | "block") })} className={`${inputClass()} ${w.material.src === "default" ? "!bg-warn-soft/60" : ""}`}>
                    <option value="brick">طابوق</option>
                    <option value="block">بلوك</option>
                  </select>
                </label>
              </div>
              <label className="mt-2 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={w.underBeam.v} onChange={(e) => setWall(w.id, { underBeam: user(e.target.checked) })} className="size-4 accent-primary" />
                تحت جسر
                <SrcTag src={w.underBeam.src} conf={null} low={low} />
              </label>
            </div>
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {m.openings.map((o, i) => (
            <div key={o.id} className="rounded-sm border border-line p-3">
              <p className="mb-2 text-sm font-bold text-ink">
                {openingNo(i)} · {o.type === "door" ? "باب" : o.type === "window" ? "شباك" : "فتحة"} {o.code}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <NumField label="العرض" unit="م" value={o.width.v} src={o.width.src} low={low} onChange={(v) => setOpening(o.id, { width: user(v) })} />
                <NumField label="الارتفاع" unit="م" value={o.height.v} src={o.height.src} low={low} onChange={(v) => setOpening(o.id, { height: user(v) })} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-[260px_minmax(0,1fr)]" aria-label="الملخص">
        <div className="ies-card p-4">
          <p className="text-xs text-muted">المساحة المبنية</p>
          <p className="mt-1 text-2xl font-bold text-primary tabular-nums">{result.builtArea.total} م²</p>
          <p className="mt-1">
            <SrcTag src={result.builtArea.src} conf={result.builtArea.conf} low={low} />
          </p>
          <p className="mt-3 text-xs text-muted">نسخة الإعدادات: <span dir="ltr">{result.configVersion}</span></p>
        </div>
        <div className="ies-card space-y-2 p-4">
          <h2 className="text-sm font-semibold text-heading">مؤشرات التدقيق والتنبيهات</h2>
          <ul className="space-y-1 text-sm">
            {result.indicators.map((i) => (
              <li key={i.key} className={`flex items-center gap-2 ${i.ok ? "text-ok" : "text-danger"}`}>
                {i.ok ? <CheckCircle2 aria-hidden className="size-4" /> : <AlertTriangle aria-hidden className="size-4" />}
                {i.label}: <b className="tabular-nums">{i.value}</b> {i.unit} <span className="text-muted">(المعتاد {i.min}–{i.max})</span>
              </li>
            ))}
            {result.warnings.map((w, i) => (
              <li key={i} className="flex items-start gap-2 text-warn">
                <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
                {w}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {result.sections.map((s) => (
        <section key={s.key} className="ies-card space-y-4 p-4" aria-labelledby={`sec-${s.key}`}>
          <h2 id={`sec-${s.key}`} className="text-base font-semibold text-heading">
            {s.title}
          </h2>
          {s.tables.map((t) => (
            <TableView key={t.key} t={t} low={low} />
          ))}
          <LinesView lines={s.lines} low={low} />
        </section>
      ))}

      <section className="ies-card space-y-3 p-4" aria-labelledby="boq-title">
        <h2 id="boq-title" className="text-base font-semibold text-heading">
          جدول الكميات الموحّد (بلا أسعار)
        </h2>
        <div tabIndex={0} role="region" aria-label="جدول الكميات الموحّد" className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-sm">
            <thead>
              <tr className="border-b border-line bg-surface text-xs text-muted">
                <th className="px-2 py-2 text-start font-semibold">التسلسل</th>
                <th className="px-2 py-2 text-start font-semibold">الوصف</th>
                <th className="px-2 py-2 text-start font-semibold">الوحدة</th>
                <th className="px-2 py-2 text-start font-semibold">الكمية</th>
                <th className="px-2 py-2 text-start font-semibold">المصدر</th>
              </tr>
            </thead>
            <tbody>
              {result.boq.map((b) => (
                <tr key={b.no + b.description} className="border-b border-line/70">
                  <td className="px-2 py-1.5 tabular-nums" dir="ltr">
                    {b.no}
                  </td>
                  <td className="px-2 py-1.5">
                    {b.description}
                    {b.note && <span className="ms-2 text-xs text-warn">{b.note}</span>}
                  </td>
                  <td className="px-2 py-1.5">{b.unit}</td>
                  <td className={`px-2 py-1.5 font-bold tabular-nums ${srcTone(b.src, b.conf, low)}`}>{b.qty}</td>
                  <td className="px-2 py-1.5">
                    <SrcTag src={b.src} conf={b.conf} low={low} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
