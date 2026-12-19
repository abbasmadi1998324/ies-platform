import type { Arc, Pt, Seg } from "./types";

/**
 * أقواس مرسومة كخطوط قصيرة متتالية (بعض طابعات PDF وبرامج الرسم تحوّل قوس دوران الباب إلى مضلع).
 * نتتبع السلاسل البسيطة (كل رأس داخلي يتصل بخطين فقط)، ونقبل السلسلة قوساً إذا:
 *  - فيها 4 خطوط على الأقل بأطوال متقاربة (بعد حذف بقايا قصيرة في الطرفين)،
 *  - الانعطاف بالاتجاه نفسه ومتوسطه 3°–30° (مع سماحية لضجيج تقريب الإحداثيات)،
 *  - كل رؤوسها على دائرة واحدة (خطأ ≤ 3% من نصف القطر)، وامتدادها بين 20° و200°.
 * الخطوط نفسها تبقى كما هي؛ نضيف القوس فقط ليُستدل به على الأبواب.
 */

/** مطابقة الرؤوس بسماحية صغيرة (الإحداثيات في PDF مقرّبة) */
const key = (p: Pt) => `${Math.round(p.x * 5)},${Math.round(p.y * 5)}`;
const d2 = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

function circle3(a: Pt, b: Pt, c: Pt): { c: Pt; r: number } | null {
  const D = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(D) < 1e-9) return null;
  const A = a.x * a.x + a.y * a.y;
  const B = b.x * b.x + b.y * b.y;
  const C = c.x * c.x + c.y * c.y;
  const ux = (A * (b.y - c.y) + B * (c.y - a.y) + C * (a.y - b.y)) / D;
  const uy = (A * (c.x - b.x) + B * (a.x - c.x) + C * (b.x - a.x)) / D;
  return { c: { x: ux, y: uy }, r: Math.hypot(a.x - ux, a.y - uy) };
}

export function polylineArcs(segs: Seg[], maxSegLen: number): Arc[] {
  const short = segs.filter((s) => !s.fill && key(s.a) !== key(s.b) && d2(s.a, s.b) <= maxSegLen);
  const nodes = new Map<string, { p: Pt; e: number[] }>();
  const node = (p: Pt) => {
    const k = key(p);
    let n = nodes.get(k);
    if (!n) nodes.set(k, (n = { p, e: [] }));
    return k;
  };
  const ends = short.map((s, i) => {
    const a = node(s.a);
    const b = node(s.b);
    nodes.get(a)!.e.push(i);
    nodes.get(b)!.e.push(i);
    return [a, b] as const;
  });
  const used = new Set<number>();
  const arcs: Arc[] = [];
  const other = (i: number, k: string) => (ends[i][0] === k ? ends[i][1] : ends[i][0]);

  for (let i = 0; i < short.length; i++) {
    if (used.has(i)) continue;
    // نمدّ السلسلة في الاتجاهين عبر الرؤوس ذات الدرجة 2
    const path: string[] = [ends[i][0], ends[i][1]];
    used.add(i);
    for (const dir of [1, 0]) {
      for (;;) {
        const tip = dir ? path[path.length - 1] : path[0];
        const n = nodes.get(tip)!;
        if (n.e.length !== 2) break;
        const nx = n.e.find((j) => !used.has(j));
        if (nx === undefined) break;
        used.add(nx);
        const k = other(nx, tip);
        if (dir) path.push(k);
        else path.unshift(k);
        if (path.length > 200) break;
      }
    }
    if (path.length < 5) continue;
    const pts = path.map((k) => nodes.get(k)!.p);
    if (key(pts[0]) === key(pts[pts.length - 1])) continue; // مضلع مغلق (دائرة أو رمز)
    // الخطوط القصيرة جداً في الطرفين (بقايا التقريب) تُحذف، ثم أطوال متقاربة حول الوسيط
    const segLen = (j: number) => d2(pts[j], pts[j + 1]);
    const sorted = pts.slice(1).map((_, j) => segLen(j)).sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)];
    while (pts.length > 2 && segLen(0) < med * 0.5) pts.shift();
    while (pts.length > 2 && segLen(pts.length - 2) < med * 0.5) pts.pop();
    if (pts.length < 5) continue;
    if (pts.slice(1).some((p, j) => d2(p, pts[j]) > med * 1.8 || d2(p, pts[j]) < med * 0.4)) continue;
    // الانعطاف: بالاتجاه نفسه (مع سماحية لضجيج تقريب الإحداثيات) ومتوسطه 3°–30°
    let sum = 0;
    let neg = 0;
    let pos = 0;
    let ok = true;
    for (let j = 1; j < pts.length - 1; j++) {
      const a1 = Math.atan2(pts[j].y - pts[j - 1].y, pts[j].x - pts[j - 1].x);
      const a2 = Math.atan2(pts[j + 1].y - pts[j].y, pts[j + 1].x - pts[j].x);
      let t = a2 - a1;
      while (t > Math.PI) t -= 2 * Math.PI;
      while (t < -Math.PI) t += 2 * Math.PI;
      const deg = t * (180 / Math.PI);
      if (Math.abs(deg) > 40) {
        ok = false;
        break;
      }
      if (deg > 1) pos++;
      else if (deg < -1) neg++;
      sum += deg;
    }
    if (!ok || (pos && neg && Math.min(pos, neg) > 1)) continue;
    const mean = Math.abs(sum) / (pts.length - 2);
    if (mean < 3 || mean > 30) continue;
    const sign = Math.sign(sum);
    const circ = circle3(pts[0], pts[Math.floor(pts.length / 2)], pts[pts.length - 1]);
    if (!circ || circ.r <= 0) continue;
    if (pts.some((p) => Math.abs(d2(p, circ.c) - circ.r) > circ.r * 0.03)) continue;
    const span = Math.abs(sum) + mean; // تقريب: مجموع الانعطافات + انعطاف واحد
    if (span < 20 || span > 200) continue;
    const ang = (p: Pt) => Math.atan2(p.y - circ.c.y, p.x - circ.c.x);
    // القوس من a0 إلى a1 تصاعدياً (عكس عقارب الساعة بإحداثيات الرسم)
    let a0 = ang(pts[0]);
    let a1 = ang(pts[pts.length - 1]);
    if (sign < 0) [a0, a1] = [a1, a0];
    while (a1 < a0) a1 += 2 * Math.PI;
    arcs.push({ c: circ.c, r: circ.r, a0, a1 });
  }
  return arcs;
}
