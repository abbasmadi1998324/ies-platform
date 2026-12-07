import type { Pt } from "./types";

/** أدوات هندسية مستوية بحتة (بلا وحدات) */

export const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
export const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
export const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y;
export const cross = (a: Pt, b: Pt) => a.x * b.y - a.y * b.x;
export const len = (a: Pt) => Math.hypot(a.x, a.y);
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const unit = (a: Pt): Pt => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l };
};
export const perp = (a: Pt): Pt => ({ x: -a.y, y: a.x });

/** زاوية الاتجاه مطوية إلى [0, π) — للخطوط غير الموجّهة */
export function lineAngle(a: Pt, b: Pt) {
  let t = Math.atan2(b.y - a.y, b.x - a.x);
  if (t < 0) t += Math.PI;
  if (t >= Math.PI - 1e-9) t -= Math.PI;
  return t;
}

export function angleDiff(a: number, b: number) {
  const d = Math.abs(a - b) % Math.PI;
  return Math.min(d, Math.PI - d);
}

/** إسقاط نقطة على خط (a→b): المعامل t والمسافة العمودية الموقعة */
export function project(p: Pt, a: Pt, b: Pt) {
  const d = sub(b, a);
  const L2 = dot(d, d) || 1;
  const t = dot(sub(p, a), d) / L2;
  const off = cross(d, sub(p, a)) / Math.sqrt(L2);
  return { t, off };
}

export function distToSegment(p: Pt, a: Pt, b: Pt) {
  const { t } = project(p, a, b);
  const c = lerp(a, b, Math.max(0, Math.min(1, t)));
  return dist(p, c);
}

/** تقاطع خطين لا نهائيين */
export function lineIntersect(a1: Pt, a2: Pt, b1: Pt, b2: Pt): Pt | null {
  const r = sub(a2, a1);
  const s = sub(b2, b1);
  const den = cross(r, s);
  if (Math.abs(den) < 1e-12) return null;
  const t = cross(sub(b1, a1), s) / den;
  return add(a1, mul(r, t));
}

/** المساحة الموقعة (موجبة لعكس عقارب الساعة في محاور رياضية) */
export function signedArea(poly: Pt[]) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    s += p.x * q.y - q.x * p.y;
  }
  return s / 2;
}
export const area = (poly: Pt[]) => Math.abs(signedArea(poly));

export function perimeter(poly: Pt[]) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) s += dist(poly[i], poly[(i + 1) % poly.length]);
  return s;
}

export function centroid(poly: Pt[]): Pt {
  const A = signedArea(poly);
  if (Math.abs(A) < 1e-12) {
    const n = poly.length || 1;
    return { x: poly.reduce((s, p) => s + p.x, 0) / n, y: poly.reduce((s, p) => s + p.y, 0) / n };
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const f = p.x * q.y - q.x * p.y;
    cx += (p.x + q.x) * f;
    cy += (p.y + q.y) * f;
  }
  return { x: cx / (6 * A), y: cy / (6 * A) };
}

export function pointInPolygon(p: Pt, poly: Pt[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function bboxOf(pts: Pt[]) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
  }
  return { x0, y0, x1, y1 };
}

/** حذف الرؤوس المكررة والمتتالية على خط واحد والنتوءات (ذهاب وإياب على الضلع نفسه) */
export function cleanPolygon(poly: Pt[], eps: number): Pt[] {
  let pts = poly.slice();
  let changed = true;
  while (changed && pts.length > 2) {
    changed = false;
    for (let i = 0; i < pts.length && pts.length > 2; i++) {
      const p = pts[(i - 1 + pts.length) % pts.length];
      const c = pts[i];
      const n = pts[(i + 1) % pts.length];
      const dup = dist(p, c) < eps;
      const col = Math.abs(cross(sub(c, p), sub(n, c))) < eps * Math.max(dist(p, c), dist(c, n), eps);
      if (dup || col) {
        pts.splice(i, 1);
        changed = true;
        i--;
      }
    }
  }
  if (pts.length < 3) pts = [];
  return pts;
}

/**
 * إزاحة مضلع بسيط إلى الداخل بمسافة مختلفة لكل ضلع (نصف سماكة الجدار).
 * offsets[i] للضلع من الرأس i إلى i+1. يعمل للمضلعات المحدبة والمقعرة المتعامدة وشبه المتعامدة.
 */
export function insetPolygon(poly: Pt[], offsets: number[]): Pt[] {
  const n = poly.length;
  if (n < 3) return poly;
  const ccw = signedArea(poly) > 0;
  const lines = poly.map((a, i) => {
    const b = poly[(i + 1) % n];
    const d = unit(sub(b, a));
    // الداخل يسار الاتجاه لعكس عقارب الساعة
    const nrm = ccw ? perp(d) : mul(perp(d), -1);
    const o = offsets[i] ?? 0;
    return { a: add(a, mul(nrm, o)), b: add(b, mul(nrm, o)) };
  });
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const prev = lines[(i - 1 + n) % n];
    const cur = lines[i];
    const x = lineIntersect(prev.a, prev.b, cur.a, cur.b);
    out.push(x ?? cur.a);
  }
  return out;
}

export const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
