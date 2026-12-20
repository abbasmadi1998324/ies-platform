import type { Pt } from "./model";

/**
 * هندسة صافية للمحرك: مساحات ومحيطات، تقاطع المضلعات المحدبة، ومساحة الاتحاد بالضم والاستبعاد.
 * تكفي لمعالجة تقاطعات الجدران (L وT و+) لأن كل جدار وعمود مستطيل (محدب) وتقاطع المحدبات محدب.
 * (اكتشاف الغرف من الخطوط في المرحلة 2 يستعمل jsts.)
 * EPS تسامح عددي للفاصلة العائمة فقط — ليس معاملاً هندسياً.
 */

const EPS = 1e-9;

export const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

export function signedArea(poly: Pt[]) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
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
  if (Math.abs(A) < EPS) return poly.reduce((c, p) => ({ x: c.x + p.x / poly.length, y: c.y + p.y / poly.length }), { x: 0, y: 0 });
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const k = a.x * b.y - b.x * a.y;
    cx += (a.x + b.x) * k;
    cy += (a.y + b.y) * k;
  }
  return { x: cx / (6 * A), y: cy / (6 * A) };
}

const ccw = (poly: Pt[]) => (signedArea(poly) < 0 ? [...poly].reverse() : poly);

/** تقاطع مضلعين محدبين (Sutherland–Hodgman) */
export function clipConvex(subject: Pt[], clip: Pt[]): Pt[] {
  let out = ccw(subject);
  const c = ccw(clip);
  for (let i = 0; i < c.length && out.length; i++) {
    const A = c[i];
    const B = c[(i + 1) % c.length];
    const inside = (p: Pt) => (B.x - A.x) * (p.y - A.y) - (B.y - A.y) * (p.x - A.x) >= -EPS;
    const cut = (p: Pt, q: Pt): Pt => {
      const d1 = (B.x - A.x) * (p.y - A.y) - (B.y - A.y) * (p.x - A.x);
      const d2 = (B.x - A.x) * (q.y - A.y) - (B.y - A.y) * (q.x - A.x);
      const t = d1 / (d1 - d2);
      return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
    };
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const P = input[j];
      const Q = input[(j + 1) % input.length];
      if (inside(Q)) {
        if (!inside(P)) out.push(cut(P, Q));
        out.push(Q);
      } else if (inside(P)) out.push(cut(P, Q));
    }
  }
  return area(out) > EPS ? out : [];
}

type Box = { x0: number; y0: number; x1: number; y1: number };
const boxOf = (p: Pt[]): Box => ({
  x0: Math.min(...p.map((q) => q.x)),
  y0: Math.min(...p.map((q) => q.y)),
  x1: Math.max(...p.map((q) => q.x)),
  y1: Math.max(...p.map((q) => q.y)),
});
const boxHit = (a: Box, b: Box) => a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.y0 < b.y1 - EPS && b.y0 < a.y1 - EPS;

/** مساحة اتحاد مضلعات محدبة بالضم والاستبعاد (التقاطعات في المخططات متفرقة فالعمق صغير) */
export function unionArea(polys: Pt[][]): number {
  const P = polys.filter((p) => p.length >= 3 && area(p) > EPS);
  const boxes = P.map(boxOf);
  let total = 0;
  const dfs = (from: number, cur: Pt[], curBox: Box, k: number) => {
    for (let j = from + 1; j < P.length; j++) {
      if (!boxHit(curBox, boxes[j])) continue;
      const inter = clipConvex(cur, P[j]);
      if (!inter.length) continue;
      const a = area(inter);
      total += k % 2 === 1 ? -a : a;
      dfs(j, inter, boxOf(inter), k + 1);
    }
  };
  for (let i = 0; i < P.length; i++) {
    total += area(P[i]);
    dfs(i, P[i], boxes[i], 1);
  }
  return total;
}

/**
 * المساحة الفعلية لكل مضلع بعد طرح ما يغطيه من سبقه في ترتيب الأولوية.
 * مجموع النتائج = مساحة الاتحاد تماماً، فلا يُحسب أي تقاطع مرتين.
 */
export function effectiveAreas(polysByPriority: Pt[][]): number[] {
  const boxes = polysByPriority.map(boxOf);
  return polysByPriority.map((p, i) => {
    const covered: Pt[][] = [];
    for (let j = 0; j < i; j++) {
      if (!boxHit(boxes[i], boxes[j])) continue;
      const inter = clipConvex(p, polysByPriority[j]);
      if (inter.length) covered.push(inter);
    }
    return area(p) - unionArea(covered);
  });
}

/** مستطيل الجدار حول محوره، مع تمديد عند الطرفين (ext0 عند a وext1 عند b) */
export function bandRect(a: Pt, b: Pt, width: number, ext0 = 0, ext1 = 0): Pt[] {
  const L = dist(a, b);
  if (L < EPS) return [];
  const ux = (b.x - a.x) / L;
  const uy = (b.y - a.y) / L;
  const nx = -uy * (width / 2);
  const ny = ux * (width / 2);
  const A = { x: a.x - ux * ext0, y: a.y - uy * ext0 };
  const B = { x: b.x + ux * ext1, y: b.y + uy * ext1 };
  return [
    { x: A.x + nx, y: A.y + ny },
    { x: B.x + nx, y: B.y + ny },
    { x: B.x - nx, y: B.y - ny },
    { x: A.x - nx, y: A.y - ny },
  ];
}

export function rectAround(c: Pt, w: number, d: number): Pt[] {
  return [
    { x: c.x - w / 2, y: c.y - d / 2 },
    { x: c.x + w / 2, y: c.y - d / 2 },
    { x: c.x + w / 2, y: c.y + d / 2 },
    { x: c.x - w / 2, y: c.y + d / 2 },
  ];
}

/** بُعد نقطة عن قطعة مستقيمة */
export function distToSegment(p: Pt, a: Pt, b: Pt) {
  const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  if (L2 < EPS) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2));
  return dist(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
}

export const degToRad = (deg: number) => (deg * Math.PI) / 180;

/** أبعاد مضلع مستطيل (4 رؤوس بزوايا قائمة ضمن تسامح بالدرجات)، وإلا null: تُحسب المساحة بالمضلع */
export function rectDims(poly: Pt[], tolDeg = 2): { l: number; w: number } | null {
  if (poly.length !== 4) return null;
  const e = poly.map((p, i) => {
    const q = poly[(i + 1) % 4];
    return { x: q.x - p.x, y: q.y - p.y };
  });
  for (let i = 0; i < 4; i++) {
    const a = e[i];
    const b = e[(i + 1) % 4];
    const c = Math.abs(a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y) || 1);
    if (c > Math.sin(degToRad(tolDeg))) return null;
  }
  const s1 = Math.hypot(e[0].x, e[0].y);
  const s2 = Math.hypot(e[1].x, e[1].y);
  return { l: Math.max(s1, s2), w: Math.min(s1, s2) };
}
