import type { Drawing } from "@/lib/plan/types";
import type { ScaleDetection } from "./scale";

/**
 * صيغة عرض مضغوطة للمخطط في المتصفح: الإحداثيات مقرّبة ومجمّعة حسب الطبقة.
 * segs/arcs أرقام متتالية: الخط [x1,y1,x2,y2]، القوس [cx,cy,r,a0,a1].
 * الإحداثيات بوحدات الرسم نفسها التي يستعملها الاستخراج (y للأسفل)، فتتطابق نقاط المعايرة مع الخادم.
 */
export type ViewLayer = { name: string; segs: number[]; fills: number[]; arcs: number[]; count: number };
export type PlanView = {
  kind: Drawing["kind"];
  unit: Drawing["unit"];
  page: number;
  pages: number;
  /** ملف متعدد المخططات: بيانات كل مخطط لشاشة الاختيار (المعاينة المصغرة بإحداثيات الرسم الأصلية) */
  sheets?: Drawing["sheets"];
  bbox: Drawing["bbox"];
  raster?: { width: number; height: number };
  layers: ViewLayer[];
  texts: { s: string; x: number; y: number; h: number; rot: number; layer: string }[];
  dims: { x1: number; y1: number; x2: number; y2: number; value: number }[];
  scale: ScaleDetection;
  warnings: string[];
};

/** أسماء الطبقات لملفات PDF (لا طبقات فيها) */
export const PDF_LAYER = { lines: "الخطوط", fills: "التهشير والتعبئة", texts: "النصوص" };

export function toView(d: Drawing, scale: ScaleDetection): PlanView {
  const w = d.bbox.x1 - d.bbox.x0;
  const h = d.bbox.y1 - d.bbox.y0;
  // دقة التقريب: جزء من مليون من قطر المخطط (أدق بكثير من أي بكسل معروض)
  const q = Math.max(Math.hypot(w, h), Number.MIN_VALUE) / 1e6;
  const dec = Math.min(12, Math.max(0, Math.ceil(-Math.log10(q))));
  const r = (v: number) => Number(v.toFixed(dec));
  const ra = (v: number) => Math.round(v * 1e4) / 1e4;
  const map = new Map<string, ViewLayer>();
  const layerOf = (name: string) => {
    let l = map.get(name);
    if (!l) map.set(name, (l = { name, segs: [], fills: [], arcs: [], count: 0 }));
    return l;
  };
  const isPdf = d.kind !== "cad";
  for (const s of d.segs) {
    const l = layerOf(isPdf ? (s.fill ? PDF_LAYER.fills : PDF_LAYER.lines) : (s.layer ?? "0"));
    (s.fill ? l.fills : l.segs).push(r(s.a.x), r(s.a.y), r(s.b.x), r(s.b.y));
    l.count++;
  }
  for (const a of d.arcs) {
    const l = layerOf(isPdf ? PDF_LAYER.lines : (a.layer ?? "0"));
    l.arcs.push(r(a.c.x), r(a.c.y), r(a.r), ra(a.a0), ra(a.a1));
    l.count++;
  }
  const texts = d.texts.map((t) => ({ s: t.s, x: r(t.p.x), y: r(t.p.y), h: r(t.h), rot: ra(t.rot), layer: isPdf ? PDF_LAYER.texts : (t.layer ?? "0") }));
  for (const t of texts) layerOf(t.layer).count++;
  return {
    kind: d.kind,
    unit: d.unit,
    page: d.page ?? 1,
    pages: d.pages ?? 1,
    sheets: d.sheets,
    bbox: d.bbox,
    raster: d.raster,
    layers: [...map.values()].sort((a, b) => b.count - a.count),
    texts,
    dims: scale.dims.map((x) => ({ x1: r(x.a.x), y1: r(x.a.y), x2: r(x.b.x), y2: r(x.b.y), value: x.value })),
    scale,
    warnings: [...d.warnings, ...scale.warnings],
  };
}
