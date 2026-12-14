import { area, bandRect, distToSegment, effectiveAreas } from "../geom";
import type { Pt } from "../model";

/**
 * عناصر شريطية (جدران، أسس شريطية، جسور أرضية): محور + عرض.
 * عند طرف متصل بعنصر آخر (تقاطع L أو T) يُمدّ المستطيل بنصف عرض العنصر الذي يتصل به،
 * فيغطي زاوية التقاطع الخارجية تماماً، ثم تُوزَّع مساحة التقاطع على العناصر بترتيب الأولوية
 * (الأعمدة أولاً ثم الأسمك ثم الأطول) فلا يُحسب أي جزء مرتين.
 */

export type Band = { id: string; a: Pt; b: Pt; w: number; priority: number };
export type BandResult = {
  id: string;
  /** المستطيل بعد التمديد عند الأطراف المتصلة */
  rect: Pt[];
  /** مساحة المستطيل كاملاً */
  rectArea: number;
  /** المساحة الفعلية بعد طرح التقاطعات والأعمدة */
  effective: number;
  /** ما يقع من حصته داخل الأعمدة (الجزء الذي تأخذه عناصر أعلى أولوية لا يُحسب هنا) */
  inColumns: number;
  ext: [number, number];
};

function extension(p: Pt, self: Band, all: Band[], tol: number) {
  let ext = 0;
  for (const o of all) {
    if (o === self) continue;
    if (distToSegment(p, o.a, o.b) <= o.w / 2 + tol) ext = Math.max(ext, o.w / 2);
  }
  return ext;
}

export function resolveBands(bands: Band[], columns: Pt[][], tol: number): BandResult[] {
  const rects = bands.map((b) => {
    const ext: [number, number] = [extension(b.a, b, bands, tol), extension(b.b, b, bands, tol)];
    return { band: b, ext, rect: bandRect(b.a, b.b, b.w, ext[0], ext[1]) };
  });
  const order = [...rects].sort((x, y) => x.band.priority - y.band.priority);
  // حصة كل عنصر بعد التقاطعات بلا أعمدة، ثم مع الأعمدة؛ الفرق = ما يخصه من الأعمدة (بلا تكرار مع عنصر أعلى أولوية)
  const own = effectiveAreas(order.map((r) => r.rect));
  const eff = effectiveAreas([...columns, ...order.map((r) => r.rect)]).slice(columns.length);
  const byId = new Map(order.map((r, i) => [r.band.id, { own: own[i], eff: eff[i] }]));
  return rects.map((r) => {
    const x = byId.get(r.band.id) ?? { own: 0, eff: 0 };
    return { id: r.band.id, rect: r.rect, rectArea: area(r.rect), effective: x.eff, inColumns: Math.max(0, x.own - x.eff), ext: r.ext };
  });
}
