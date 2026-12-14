"use client";

import { AlertTriangle, Loader2, ScanSearch } from "lucide-react";
import type { QConfig } from "@/config/quantities";
import type { ExtractResult } from "@/lib/quantities/extract";
import { srcLabels } from "@/lib/quantities/model";
import { btn } from "@/components/ui/controls";
import { COLORS, elKindLabels, type ElKind, type OverlayEl } from "./extractOverlay";

/**
 * لوحة الاستخراج التلقائي (المرحلة 2): زر الاستخراج، ملخص الأعداد، قائمة العناصر المرقّمة بثقتها،
 * دليل العنصر المختار، جدول الفتحات المقروء، والمناسيب والتنبيهات. لا تعديل في هذه المرحلة (شاشة التصحيح في المرحلة 3).
 */

type Props = {
  cfg: QConfig;
  ex: ExtractResult | null;
  els: OverlayEl[];
  loading: boolean;
  error: string | null;
  canRun: boolean;
  stale: boolean;
  onRun: () => void;
  selected: string | null;
  onSelect: (id: string | null) => void;
  shown: Set<ElKind>;
  onToggle: (k: ElKind) => void;
};

const pctOf = (c: number | null) => (c === null ? "—" : `${Math.round(c * 100)}%`);

export default function ExtractPanel({ cfg, ex, els, loading, error, canRun, stale, onRun, selected, onSelect, shown, onToggle }: Props) {
  const s = ex?.stats;
  const m = ex?.model;
  const detail = (e: OverlayEl): string => {
    if (!m) return "";
    if (e.kind === "walls") {
      const w = m.walls.find((x) => x.id === e.id)!;
      const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
      return `${w.kind.v === "external" ? "خارجي" : "داخلي"} — ${L.toFixed(2)} م × ${w.t.v} م`;
    }
    if (e.kind === "openings") {
      const o = m.openings.find((x) => x.id === e.id)!;
      const type = o.type === "door" ? (o.role === "main" ? "باب رئيسي" : "باب") : o.type === "window" ? "شباك" : "فتحة";
      return `${type}${o.code ? ` ${o.code}` : ""} — ${o.width.v} × ${o.height.v} م`;
    }
    if (e.kind === "rooms") {
      const r = m.rooms.find((x) => x.id === e.id)!;
      let a = 0;
      r.polygon.forEach((p, i) => {
        const q = r.polygon[(i + 1) % r.polygon.length];
        a += p.x * q.y - q.x * p.y;
      });
      return `${r.name} — ${Math.abs(a / 2).toFixed(2)} م²${r.wet.v ? (r.wet.v === "bath" ? " (رطب: حمام)" : " (رطب: مطبخ)") : ""}`;
    }
    if (e.kind === "columns") {
      const c = m.columns.find((x) => x.id === e.id)!;
      return `${c.w.v} × ${c.d.v} م`;
    }
    const i = ex!.stairsGeo.findIndex((x) => x.id === e.id);
    const st = m.stairs[i];
    return `${st.steps.v} درجة — عرض ${st.width.v} م، نائمة ${st.tread.v} م`;
  };
  const sel = els.find((e) => e.id === selected);

  return (
    <section className="ies-card space-y-3 p-4" aria-labelledby="extract-title">
      <h2 id="extract-title" className="flex items-center gap-2 text-base font-semibold text-primary">
        <ScanSearch aria-hidden className="size-4" /> الاستخراج التلقائي
      </h2>
      <button type="button" className={btn.primary} onClick={onRun} disabled={!canRun || loading} data-testid="extract-run">
        {loading ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <ScanSearch aria-hidden className="size-4" />}
        {ex ? "إعادة الاستخراج" : "استخراج الجدران والفتحات والغرف"}
      </button>
      {!canRun && <p className="text-xs text-warn">عايِر المخطط أولاً: الاستخراج يحتاج مقياساً.</p>}
      {stale && <p className="text-xs text-warn">تغيّر المقياس بعد الاستخراج: أعد الاستخراج لتحديث الأطوال.</p>}
      {error && (
        <p role="alert" className="rounded-sm bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {ex && s && (
        <>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm" data-testid="extract-stats">
            <dt className="text-muted">الجدران</dt>
            <dd className="tabular-nums">
              {s.walls} ({s.external} خارجي، {s.internal} داخلي)
            </dd>
            <dt className="text-muted">أطوال المحاور</dt>
            <dd className="tabular-nums">{s.wallLength.toFixed(2)} م</dd>
            <dt className="text-muted">السماكات</dt>
            <dd className="tabular-nums">{ex.thicknesses.length ? ex.thicknesses.join("، ") + " م" : "—"}</dd>
            <dt className="text-muted">الأبواب</dt>
            <dd className="tabular-nums">{s.doors}</dd>
            <dt className="text-muted">الشبابيك</dt>
            <dd className="tabular-nums">{s.windows}</dd>
            <dt className="text-muted">فتحات مفتوحة</dt>
            <dd className="tabular-nums">{s.openings}</dd>
            <dt className="text-muted">الغرف</dt>
            <dd className="tabular-nums">{s.rooms}</dd>
            <dt className="text-muted">الأعمدة</dt>
            <dd className="tabular-nums">{s.columns}</dd>
            <dt className="text-muted">الدرج</dt>
            <dd className="tabular-nums">{s.stairs}</dd>
            <dt className="text-muted">البصمة</dt>
            <dd className="tabular-nums">{s.footprintArea !== null && s.footprintPerimeter !== null ? `${s.footprintArea.toFixed(2)} م² / محيط ${s.footprintPerimeter.toFixed(2)} م` : "—"}</dd>
            {ex.levels.length > 0 && (
              <>
                <dt className="text-muted">المناسيب</dt>
                <dd className="tabular-nums" dir="ltr">
                  {ex.levels.map((l) => (l > 0 ? `+${l.toFixed(2)}` : l.toFixed(2))).join("  ")}
                </dd>
              </>
            )}
          </dl>

          <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            <span>
              <span className="inline-block size-2.5 rounded-full align-middle" style={{ background: COLORS.external }} /> ثقة كافية
            </span>
            <span>
              <span className="inline-block size-2.5 rounded-full align-middle" style={{ background: COLORS.low }} /> افتراضية أو ثقة أقل من {Math.round(cfg.general.lowConfidence.value * 100)}% — راجعها
            </span>
          </p>

          {ex.warnings.map((w, i) => (
            <p key={i} className="flex items-start gap-1.5 text-xs text-warn">
              <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
              {w}
            </p>
          ))}

          {sel && (
            <div className="rounded-sm border border-line bg-accent-soft p-2 text-xs" aria-live="polite">
              <p className="font-bold text-ink">
                {sel.label}: {detail(sel)}
              </p>
              <p className="mt-1 text-muted">{ex.evidence[sel.id]}</p>
              <p className="mt-1 text-muted">
                المصدر: {srcLabels.plan}، الثقة {pctOf(sel.conf)}
              </p>
            </div>
          )}

          {(Object.keys(elKindLabels) as ElKind[]).map((k) => {
            const list = els.filter((e) => e.kind === k);
            if (!list.length) return null;
            return (
              <details key={k} className="rounded-sm border border-line" open={k !== "walls"}>
                <summary className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-sm font-semibold text-ink">
                  <input type="checkbox" className="size-4 accent-primary" checked={shown.has(k)} onChange={() => onToggle(k)} onClick={(e) => e.stopPropagation()} aria-label={`إظهار ${elKindLabels[k]} على المخطط`} />
                  {elKindLabels[k]} ({list.length})
                  <span className="ms-auto text-xs font-normal text-muted">{list.filter((e) => e.low).length ? `${list.filter((e) => e.low).length} للمراجعة` : ""}</span>
                </summary>
                <ul className="max-h-56 overflow-y-auto border-t border-line text-xs">
                  {list.map((e) => (
                    <li key={e.id}>
                      <button type="button" onClick={() => onSelect(e.id === selected ? null : e.id)} aria-pressed={e.id === selected} className={`flex w-full items-center gap-2 px-2 py-1 text-start hover:bg-accent-soft ${e.id === selected ? "bg-accent-soft" : ""}`}>
                        <span className="min-w-8 rounded-sm px-1 text-center font-bold text-white" style={{ background: e.low ? COLORS.low : COLORS.label }}>
                          {e.label}
                        </span>
                        <span className="min-w-0 flex-1 truncate">{detail(e)}</span>
                        <span className={`tabular-nums ${e.low ? "text-warn" : "text-muted"}`}>{pctOf(e.conf)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}

          {ex.schedule.length > 0 && (
            <div>
              <h3 className="mb-1 text-sm font-semibold text-ink">جدول الفتحات المقروء من المخطط</h3>
              <table className="w-full text-xs tabular-nums">
                <thead>
                  <tr className="text-muted">
                    <th className="text-start font-normal">الرمز</th>
                    <th className="text-start font-normal">العرض</th>
                    <th className="text-start font-normal">الارتفاع</th>
                    <th className="text-start font-normal">العدد في المسقط</th>
                  </tr>
                </thead>
                <tbody>
                  {ex.schedule.map((r) => (
                    <tr key={r.code} className={r.used ? "" : "text-warn"}>
                      <td>{r.code}</td>
                      <td>{r.width}</td>
                      <td>{r.height}</td>
                      <td>{r.used}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-muted">هذه نتيجة آلية للمراجعة فقط: التصحيح والحفظ وحساب الكميات في المراحل التالية.</p>
        </>
      )}
    </section>
  );
}
