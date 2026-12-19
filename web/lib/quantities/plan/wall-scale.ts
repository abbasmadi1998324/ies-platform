import type { QConfig } from "@/config/quantities";
import type { Drawing } from "@/lib/plan/types";
import { extractPlan } from "../extract";
import type { ScaleCandidate } from "./scale";

/**
 * مقياس تقديري من سماكة الجدران — للمخططات المتجهة التي لا تحمل أبعاداً مكتوبة قابلة للقراءة
 * (مثلاً أرقام الأبعاد محوّلة إلى خطوط، أو PDF مطبوع «ملء الصفحة» بلا مقياس مكتوب).
 *
 * الفكرة: الجدار الخارجي في البيوت العراقية سماكته نحو 25 سم (طابوق 24 سم + لبخ). نقرأ المخطط بمقياس أولي (1:100 ثم 1:50 و1:200)،
 * فنجمع سماكات الجدران المكتشفة بوحدات الرسم في عناقيد مرجّحة بالطول، ونعدّ أسمك عنقود له ≥15% من أطوال الجدران
 * هو الجدار الخارجي، فيكون المتر لكل وحدة = 0.25 ÷ سماكته. ثم نتحقق أن النتيجة معقولة (جدران كافية ومساحة بين 20 و3000 م²).
 * جُرّب على أربعة مخططات معروفة المقياس: الخطأ 0.1–4%.
 */

const METERS_PER_PT = 0.0254 / 72;
/** سماكة الجدار الخارجي المرجعية (م) */
export const REF_WALL_M = 0.25;

type Cluster = { t: number; len: number };

function thicknessClusters(d: Drawing, mpu: number, cfg: QConfig): Cluster[] {
  const m = extractPlan(d, mpu, cfg, "scale-probe").model;
  const items = m.walls.map((w) => ({ t: w.t.v / mpu, len: Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) / mpu })).sort((a, b) => a.t - b.t);
  const cs: Cluster[] = [];
  for (const x of items) {
    const c = cs.find((c) => Math.abs(x.t / c.t - 1) < 0.12);
    if (c) {
      c.t = (c.t * c.len + x.t * x.len) / (c.len + x.len);
      c.len += x.len;
    } else cs.push({ t: x.t, len: x.len });
  }
  const total = cs.reduce((s, c) => s + c.len, 0);
  return cs.filter((c) => c.len >= 0.15 * total).sort((a, b) => b.t - a.t);
}

export function wallThicknessScale(d: Drawing, cfg: QConfig): ScaleCandidate | null {
  if (d.kind === "pdf-raster" || d.kind === "image" || d.segs.length < 40) return null;
  // مقياس أولي بوحدات الرسم: PDF بالنقاط (1:100)، وCAD بالمليمتر عادة
  const base = d.unit === "pt" ? 100 * METERS_PER_PT : 0.001;
  for (const k of [1, 0.5, 2]) {
    let cs: Cluster[];
    try {
      cs = thicknessClusters(d, base * k, cfg);
    } catch {
      continue;
    }
    if (!cs.length) continue;
    const mpu = REF_WALL_M / cs[0].t;
    let ok = false;
    let walls = 0;
    let area = 0;
    try {
      const m = extractPlan(d, mpu, cfg, "scale-probe").model;
      walls = m.walls.length;
      const b = m.walls.reduce((r, w) => ({ x0: Math.min(r.x0, w.a.x, w.b.x), y0: Math.min(r.y0, w.a.y, w.b.y), x1: Math.max(r.x1, w.a.x, w.b.x), y1: Math.max(r.y1, w.a.y, w.b.y) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
      area = walls ? (b.x1 - b.x0) * (b.y1 - b.y0) : 0;
      ok = walls >= 6 && area >= 20 && area <= 3000;
    } catch {
      ok = false;
    }
    if (!ok) continue;
    const scaleN = d.unit === "pt" ? Math.round(mpu / METERS_PER_PT) : null;
    return {
      method: "wall-thickness",
      metersPerUnit: mpu,
      checks: { total: 0, matched: 0, maxErrPct: null },
      confidence: null,
      detail: `تقدير من سماكة الجدران: الجدار الخارجي ${cs[0].t.toFixed(1)} وحدة رسم = ${REF_WALL_M * 100} سم${scaleN ? ` (مقياس قرابة 1:${scaleN})` : ""}، ${walls} جداراً.`,
    };
  }
  return null;
}
