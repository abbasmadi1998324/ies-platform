import type { Arc, BlockRef, Drawing, OpeningType, Pt, Seg } from "../types";
import { dist, distToSegment, lineAngle } from "../geom";

/**
 * استخراج الجدران من خطوط الرسم (وليس من حدود الفضاءات):
 * 1. توحيد الخطوط المتسامتة (المقطّعة بسبب الفتحات أو التهشير).
 * 2. أزواج خطوط متوازية تفصلها مسافة بمدى سماكات الجدران ⇐ شريط جدار (محور + سماكة).
 *    السماكات الفعلية تُستنتج من توزيع المسافات في الملف نفسه (قمم المدرج التكراري)، لا من قيمة مفترضة.
 * 3. خطوط داخل الشريط بين الوجهين ⇐ شباك (خطوط الزجاج).
 * 4. شرائط متسامتة بينها فجوة ⇐ جدار واحد بفتحة (باب إن وُجد قوس الدوران أو بلوك باب).
 * كل الأطوال هنا بوحدات الرسم؛ mpu يحوّل حدود البحث من المتر.
 */

export type Line = { th: number; c: number; s0: number; s1: number; segs: Seg[] };
export type Piece = { th: number; c: number; s0: number; s1: number; t: number; inner: [number, number][] };
export type GapOpening = { s0: number; s1: number; type: OpeningType; evidence: string; certain: boolean };
export type RawWall = { th: number; c: number; s0: number; s1: number; t: number; openings: GapOpening[]; windows: [number, number][] };

const dirOf = (th: number): Pt => ({ x: Math.cos(th), y: Math.sin(th) });
const nrmOf = (th: number): Pt => ({ x: -Math.sin(th), y: Math.cos(th) });
export const at = (th: number, c: number, s: number): Pt => {
  const d = dirOf(th);
  const n = nrmOf(th);
  return { x: d.x * s + n.x * c, y: d.y * s + n.y * c };
};

const NON_WALL_LAYER = /dim|بعد|ابعاد|text|نص|furn|اثاث|أثاث|grid|محاور|axis|hatch|تهشير|defpoint|title|frame|اطار|sanit|صحي|elec|كهرب/i;

/** الخطوط المرشحة: ليست خطوط أبعاد، أطول من 12 سم، وخارج طبقات الأبعاد والأثاث */
function candidateLines(d: Drawing, mpu: number, dimSegs: Set<Seg>): Line[] {
  const minLen = 0.12 / mpu;
  const raw: Line[] = [];
  for (const s of d.segs) {
    if (dimSegs.has(s)) continue;
    if (s.layer && NON_WALL_LAYER.test(s.layer)) continue;
    const L = dist(s.a, s.b);
    if (L < minLen) continue;
    const th = lineAngle(s.a, s.b);
    const dd = dirOf(th);
    const n = nrmOf(th);
    const ka = dd.x * s.a.x + dd.y * s.a.y;
    const kb = dd.x * s.b.x + dd.y * s.b.y;
    const c = (n.x * (s.a.x + s.b.x) + n.y * (s.a.y + s.b.y)) / 2;
    raw.push({ th, c, s0: Math.min(ka, kb), s1: Math.max(ka, kb), segs: [s] });
  }
  return raw;
}

/** تجميع حسب الزاوية (تسامح 0.6°) ثم دمج المتسامت المتلاصق */
function bucketAndMerge(lines: Line[], mpu: number) {
  const tolA = 0.0105;
  const sorted = [...lines].sort((a, b) => a.th - b.th);
  const buckets: Line[][] = [];
  for (const l of sorted) {
    const last = buckets[buckets.length - 1];
    if (last && l.th - last[last.length - 1].th <= tolA) last.push(l);
    else buckets.push([l]);
  }
  // الزاوية قرب π تساوي قرب 0
  if (buckets.length > 1) {
    const first = buckets[0];
    const last = buckets[buckets.length - 1];
    if (first[0].th + Math.PI - last[last.length - 1].th <= tolA) {
      for (const l of last) {
        const ref = first[0].th;
        // نعيد التعبير عن الخط بزاوية ref ⇐ الاتجاه معكوس: c و s تنعكس إشارتهما
        first.push({ th: ref, c: -l.c, s0: -l.s1, s1: -l.s0, segs: l.segs });
      }
      buckets.pop();
    }
  }
  const epsC = 0.012 / mpu;
  const gapS = 0.02 / mpu;
  const out: { th: number; lines: Line[] }[] = [];
  for (const b of buckets) {
    const th = b.reduce((s, l) => s + l.th, 0) / b.length;
    // إعادة الإسقاط على الزاوية الموحدة
    const dd = dirOf(th);
    const n = nrmOf(th);
    const proj = b.map((l) => {
      const pts = l.segs.flatMap((s) => [s.a, s.b]);
      const ks = pts.map((p) => dd.x * p.x + dd.y * p.y);
      const cs = pts.map((p) => n.x * p.x + n.y * p.y);
      return { th, c: cs.reduce((s, v) => s + v, 0) / cs.length, s0: Math.min(...ks), s1: Math.max(...ks), segs: l.segs };
    });
    proj.sort((x, y) => x.c - y.c);
    const merged: Line[] = [];
    let group: Line[] = [];
    const flush = () => {
      if (!group.length) return;
      group.sort((x, y) => x.s0 - y.s0);
      let cur = { ...group[0], segs: [...group[0].segs] };
      for (let i = 1; i < group.length; i++) {
        const g = group[i];
        if (g.s0 <= cur.s1 + gapS) {
          cur.s1 = Math.max(cur.s1, g.s1);
          cur.segs.push(...g.segs);
        } else {
          merged.push(cur);
          cur = { ...g, segs: [...g.segs] };
        }
      }
      merged.push(cur);
      group = [];
    };
    for (const l of proj) {
      if (group.length && l.c - group[0].c > epsC) flush();
      group.push(l);
    }
    flush();
    out.push({ th, lines: merged.sort((x, y) => x.c - y.c) });
  }
  return out;
}

/** قمم سماكات الجدران من المدرج التكراري الموزون بطول التداخل */
export function thicknessPeaks(cands: { t: number; w: number }[], mpu: number): number[] {
  if (!cands.length) return [];
  const bin = 0.01 / mpu;
  const hist = new Map<number, number>();
  for (const c of cands) {
    const k = Math.round(c.t / bin);
    hist.set(k, (hist.get(k) ?? 0) + c.w);
  }
  const total = [...hist.values()].reduce((s, v) => s + v, 0);
  // تنعيم بنافذة ±1
  const keys = [...hist.keys()].sort((a, b) => a - b);
  const smooth = (k: number) => (hist.get(k - 1) ?? 0) + (hist.get(k) ?? 0) + (hist.get(k + 1) ?? 0);
  const peaks: { k: number; w: number }[] = [];
  for (const k of keys) {
    const w = smooth(k);
    if (w >= smooth(k - 1) && w > smooth(k + 1) && w >= total * 0.06) peaks.push({ k, w });
  }
  return peaks
    .sort((a, b) => b.w - a.w)
    .slice(0, 4)
    .map((p) => {
      // مركز ثقل القمة
      let s = 0;
      let ws = 0;
      for (let k = p.k - 1; k <= p.k + 1; k++) {
        s += k * (hist.get(k) ?? 0);
        ws += hist.get(k) ?? 0;
      }
      return (s / (ws || 1)) * bin;
    });
}

/** طرح مجالات محجوزة من مجال */
function subtract(iv: [number, number], used: [number, number][]): [number, number][] {
  let parts: [number, number][] = [iv];
  for (const [u0, u1] of used) {
    const next: [number, number][] = [];
    for (const [a, b] of parts) {
      if (u1 <= a || u0 >= b) next.push([a, b]);
      else {
        if (u0 > a) next.push([a, u0]);
        if (u1 < b) next.push([u1, b]);
      }
    }
    parts = next;
  }
  return parts;
}

export function extractWallPieces(d: Drawing, mpu: number, dimSegs: Set<Seg>) {
  const buckets = bucketAndMerge(candidateLines(d, mpu, dimSegs), mpu);
  const tMin = 0.06 / mpu;
  const tMax = 0.55 / mpu;
  const minOverlap = 0.2 / mpu;

  // كل الأزواج المرشحة
  type Cand = { b: number; i: number; j: number; t: number; o0: number; o1: number };
  const cands: Cand[] = [];
  buckets.forEach((bk, b) => {
    const L = bk.lines;
    for (let i = 0; i < L.length; i++) {
      for (let j = i + 1; j < L.length; j++) {
        const t = L[j].c - L[i].c;
        if (t < tMin) continue;
        if (t > tMax) break;
        const o0 = Math.max(L[i].s0, L[j].s0);
        const o1 = Math.min(L[i].s1, L[j].s1);
        if (o1 - o0 >= minOverlap) cands.push({ b, i, j, t, o0, o1 });
      }
    }
  });
  // الأزواج «المتجاورة» فقط (لا خط بينهما على طول التداخل) تحدد سماكات الجدران الحقيقية
  const adjacent = cands.filter((c) => {
    const L = buckets[c.b].lines;
    for (let k = c.i + 1; k < c.j; k++) if (Math.min(L[k].s1, c.o1) - Math.max(L[k].s0, c.o0) > (c.o1 - c.o0) * 0.5) return false;
    return true;
  });
  const peaks = thicknessPeaks(
    adjacent.map((c) => ({ t: c.t, w: c.o1 - c.o0 })),
    mpu,
  );
  const matchPeak = (t: number) => peaks.find((p) => Math.abs(t - p) <= Math.max(p * 0.12, 0.012 / mpu));

  // قبول جشع بحسب طول التداخل، مع حجز جانبي كل خط
  const usedUp = new Map<string, [number, number][]>();
  const usedDown = new Map<string, [number, number][]>();
  const key = (b: number, i: number) => `${b}:${i}`;
  const pieces: Piece[] = [];
  for (const c of [...cands].filter((x) => matchPeak(x.t)).sort((a, b) => b.o1 - b.o0 - (a.o1 - a.o0))) {
    const ku = key(c.b, c.i);
    const kd = key(c.b, c.j);
    const free = subtract([c.o0, c.o1], [...(usedUp.get(ku) ?? []), ...(usedDown.get(kd) ?? [])]);
    for (const [a, b] of free) {
      if (b - a < minOverlap * 0.75) continue;
      // خطوط بين الوجهين ضمن هذا الجزء: إن غطت معظمه فالزوج ليس جداراً (خطان من جدارين متجاورين)
      const L = buckets[c.b].lines;
      const inner: [number, number][] = [];
      for (let k = c.i + 1; k < c.j; k++) {
        const x0 = Math.max(L[k].s0, a);
        const x1 = Math.min(L[k].s1, b);
        if (x1 - x0 > 0.05 / mpu) inner.push([x0, x1]);
      }
      const innerLen = inner.reduce((s, [x0, x1]) => s + (x1 - x0), 0);
      if (innerLen > (b - a) * 0.85 && b - a > 4.5 / mpu) continue;
      pieces.push({ th: buckets[c.b].th, c: (L[c.i].c + L[c.j].c) / 2, s0: a, s1: b, t: matchPeak(c.t)!, inner });
      usedUp.set(ku, [...(usedUp.get(ku) ?? []), [a, b]]);
      usedDown.set(kd, [...(usedDown.get(kd) ?? []), [a, b]]);
    }
  }
  return { pieces, peaks };
}

/** هل يمر جدار غير موازٍ عبر الفجوة؟ (تقاطع/التقاء جدار عمودي — ليست فتحة) */
function gapCovered(p: { th: number; c: number }, g0: number, g1: number, t: number, all: Piece[]) {
  const A = at(p.th, p.c, g0);
  const B = at(p.th, p.c, g1);
  for (const q of all) {
    if (Math.abs(Math.sin(q.th - p.th)) < 0.34) continue;
    const qa = at(q.th, q.c, q.s0);
    const qb = at(q.th, q.c, q.s1);
    const reach = t / 2 + q.t / 2 + 0.02 * t;
    // طرف الجدار العمودي داخل الفجوة، أو محوره يقطعها
    const mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
    if (distToSegment(mid, qa, qb) <= reach + (dist(A, B) / 2) * 0.2) return true;
    if (Math.min(distToSegment(qa, A, B), distToSegment(qb, A, B)) <= reach) return true;
  }
  return false;
}

const DOOR_BLOCK = /door|باب|ابواب|flush|single|double|swing|sliding.?door|^d\d|_d\d/i;
const WINDOW_BLOCK = /window|شباك|شبابيك|fixed|casement|awning|^w\d|_w\d|glaz/i;

/** تحديد نوع فتحة الفجوة من أقواس الدوران والبلوكات */
function classifyGap(A: Pt, B: Pt, t: number, mpu: number, arcs: Arc[], blocks: BlockRef[]): { type: OpeningType; evidence: string; certain: boolean } {
  const g = dist(A, B);
  const near = (p: Pt, q: Pt, r: number) => dist(p, q) <= r;
  const hingeTol = t * 1.2 + 0.08 / mpu;
  const doorArcs = arcs.filter((a) => a.r >= g * 0.4 && a.r <= g * 1.15 && (near(a.c, A, hingeTol) || near(a.c, B, hingeTol)));
  if (doorArcs.length) return { type: "door", evidence: doorArcs.length > 1 ? "قوسا دوران (باب بدرفتين)" : "قوس دوران الباب", certain: true };
  const mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
  for (const b of blocks) {
    const pad = t;
    if (mid.x < b.bbox.x0 - pad || mid.x > b.bbox.x1 + pad || mid.y < b.bbox.y0 - pad || mid.y > b.bbox.y1 + pad) continue;
    if (DOOR_BLOCK.test(b.name)) return { type: "door", evidence: `بلوك «${b.name.slice(0, 40)}»`, certain: true };
    if (WINDOW_BLOCK.test(b.name)) return { type: "window", evidence: `بلوك «${b.name.slice(0, 40)}»`, certain: true };
  }
  const gm = g * mpu;
  if (gm >= 0.6 && gm <= 1.3) return { type: "door", evidence: "فجوة بعرض باب دون رمز دوران", certain: false };
  return { type: "opening", evidence: "فجوة في الجدار دون رمز باب أو شباك", certain: false };
}

/**
 * دمج الشرائط المتسامتة إلى جدران مع فتحاتها.
 * الفجوة ≤ 3.2 م بين شريطين بنفس المحور والسماكة: فتحة، إلا إن كان جدار عمودي يمر عبرها.
 */
export function assembleWalls(pieces: Piece[], d: Drawing, mpu: number): RawWall[] {
  const maxGap = 3.2 / mpu;
  const groups = new Map<string, Piece[]>();
  // تجميع حسب الزاوية والمحور (بتسامح ربع السماكة)
  const sorted = [...pieces].sort((a, b) => a.th - b.th || a.c - b.c);
  const used = new Set<Piece>();
  let gid = 0;
  for (const p of sorted) {
    if (used.has(p)) continue;
    const g: Piece[] = [p];
    used.add(p);
    for (const q of sorted) {
      if (used.has(q)) continue;
      if (Math.abs(q.th - p.th) > 0.0105 || Math.abs(q.c - p.c) > p.t * 0.3 || Math.abs(q.t - p.t) > p.t * 0.15) continue;
      g.push(q);
      used.add(q);
    }
    groups.set(String(gid++), g);
  }
  const walls: RawWall[] = [];
  for (const g of groups.values()) {
    g.sort((a, b) => a.s0 - b.s0);
    let cur: RawWall = { th: g[0].th, c: g[0].c, s0: g[0].s0, s1: g[0].s1, t: g[0].t, openings: [], windows: [...g[0].inner] };
    for (let i = 1; i < g.length; i++) {
      const q = g[i];
      const gap = q.s0 - cur.s1;
      if (gap <= 0.03 / mpu) {
        cur.s1 = Math.max(cur.s1, q.s1);
        cur.windows.push(...q.inner);
        continue;
      }
      if (gap <= maxGap) {
        if (!gapCovered(cur, cur.s1, q.s0, cur.t, pieces)) {
          const A = at(cur.th, cur.c, cur.s1);
          const B = at(cur.th, cur.c, q.s0);
          const cls = classifyGap(A, B, cur.t, mpu, d.arcs, d.blocks);
          cur.openings.push({ s0: cur.s1, s1: q.s0, ...cls });
        }
        cur.s1 = Math.max(cur.s1, q.s1);
        cur.windows.push(...q.inner);
        continue;
      }
      walls.push(cur);
      cur = { th: q.th, c: q.c, s0: q.s0, s1: q.s1, t: q.t, openings: [], windows: [...q.inner] };
    }
    walls.push(cur);
  }
  // الشبابيك: دمج خطوط الزجاج المتداخلة، وقبول الأطوال المعقولة فقط
  for (const w of walls) {
    const iv = w.windows.sort((a, b) => a[0] - b[0]);
    const merged: [number, number][] = [];
    for (const [a, b] of iv) {
      const last = merged[merged.length - 1];
      if (last && a <= last[1] + 0.03 / mpu) last[1] = Math.max(last[1], b);
      else merged.push([a, b]);
    }
    w.windows = merged.filter(([a, b]) => (b - a) * mpu >= 0.35 && (b - a) * mpu <= 4.5 && (b - a) < (w.s1 - w.s0) * 0.9);
  }
  return walls.filter((w) => (w.s1 - w.s0) * mpu >= 0.3);
}
