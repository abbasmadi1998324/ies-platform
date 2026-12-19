import { frac } from "../core";
import { angleDiff, dist, distToSegment } from "@/lib/plan/geom";
import type { Pt } from "@/lib/plan/types";
import { at, type Bucket, type Ctx, subtract } from "./lines";

/**
 * الجدران من خطوط الرسم:
 * 1. أزواج خطوط متوازية «متجاورة» (لا خط بينهما) تفصلها مسافة ضمن مدى السماكات ⇐ شرائط مرشحة.
 * 2. سماكات الجدران الفعلية تُستنتج من توزيع المسافات في الملف نفسه (قمم المدرج التكراري الموزون بالطول).
 * 3. قبول جشع للأزواج المطابقة لقمة (الأطول أولاً) مع حجز وجهي كل خط حتى لا يُستعمل الوجه لجدارين.
 * 4. دمج الشرائط المتسامتة بنفس السماكة إلى جدار واحد؛ الفجوة بينها فتحة إلا إذا عبرها جدار متقاطع.
 * كل الأطوال بوحدات الرسم؛ العتبات من cfg.extract و cfg.walls (بالمتر).
 */

export type Piece = { b: number; th: number; c: number; s0: number; s1: number; t: number };
export type Gap = { s0: number; s1: number };
export type RawWall = { b: number; th: number; c: number; s0: number; s1: number; t: number; gaps: Gap[]; pieces: number };

/** قمم السماكات من مدرج تكراري موزون بطول التداخل */
export function thicknessPeaks(cands: { t: number; w: number }[], x: Ctx): number[] {
  if (!cands.length) return [];
  const { X, u } = x;
  const bin = u(X.peakBin.value);
  const hist = new Map<number, number>();
  for (const c of cands) {
    const k = Math.round(c.t / bin);
    hist.set(k, (hist.get(k) ?? 0) + c.w);
  }
  const total = [...hist.values()].reduce((s, v) => s + v, 0);
  const smooth = (k: number) => (hist.get(k - 1) ?? 0) + (hist.get(k) ?? 0) + (hist.get(k + 1) ?? 0);
  // اختيار جشع بالوزن المنعّم مع كبت الخانة المجاورة لقمة مختارة (القمة المعزولة في خانة واحدة تُقبل أيضاً)
  const order = [...hist.keys()].sort((a, b) => smooth(b) - smooth(a) || (hist.get(b) ?? 0) - (hist.get(a) ?? 0));
  const peaks: { k: number; w: number }[] = [];
  for (const k of order) {
    const w = smooth(k);
    if (w < total * frac(X.peakMinShare.value)) break;
    if (peaks.some((p) => Math.abs(p.k - k) <= 1)) continue;
    peaks.push({ k, w });
  }
  return peaks
    .slice(0, X.peakMaxCount.value)
    .map((p) => {
      let s = 0;
      let ws = 0;
      for (let k = p.k - 1; k <= p.k + 1; k++) {
        s += k * (hist.get(k) ?? 0);
        ws += hist.get(k) ?? 0;
      }
      return (s / (ws || 1)) * bin;
    })
    .sort((a, b) => a - b);
}

export function wallPieces(buckets: Bucket[], x: Ctx) {
  const { X, u, cfg } = x;
  const tMin = u(cfg.walls.tMin.value);
  const tMax = u(cfg.walls.tMax.value);
  const minOverlap = u(X.minOverlap.value);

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
  // الأزواج المتجاورة فقط (لا خط بينهما على معظم التداخل) تحدد السماكات الحقيقية
  const adjacent = cands.filter((c) => {
    const L = buckets[c.b].lines;
    for (let k = c.i + 1; k < c.j; k++) if (Math.min(L[k].s1, c.o1) - Math.max(L[k].s0, c.o0) > (c.o1 - c.o0) / 2) return false;
    return true;
  });
  const peaks = thicknessPeaks(
    adjacent.map((c) => ({ t: c.t, w: c.o1 - c.o0 })),
    x,
  );
  const matchPeak = (t: number) => {
    let best: number | null = null;
    for (const p of peaks) {
      const tol = Math.max(p * frac(X.peakTolPct.value), u(X.peakTolAbs.value));
      if (Math.abs(t - p) <= tol && (best === null || Math.abs(t - p) < Math.abs(t - best))) best = p;
    }
    return best;
  };

  const usedUp = new Map<string, [number, number][]>();
  const usedDown = new Map<string, [number, number][]>();
  const key = (b: number, i: number) => `${b}:${i}`;
  const pieces: Piece[] = [];
  const innerMin = u(X.innerMinLen.value);
  const longLen = u(X.innerLongLen.value);
  for (const c of cands.filter((q) => matchPeak(q.t) !== null).sort((a, b) => b.o1 - b.o0 - (a.o1 - a.o0))) {
    const ku = key(c.b, c.i);
    const kd = key(c.b, c.j);
    const free = subtract([c.o0, c.o1], [...(usedUp.get(ku) ?? []), ...(usedDown.get(kd) ?? [])]);
    const L = buckets[c.b].lines;
    for (const [a, b] of free) {
      if (b - a < minOverlap) continue;
      // خطوط تملأ الشريط الطويل بين الوجهين ⇐ خطان من جدارين متجاورين لا جدار واحد
      let innerLen = 0;
      for (let k = c.i + 1; k < c.j; k++) {
        const x0 = Math.max(L[k].s0, a);
        const x1 = Math.min(L[k].s1, b);
        if (x1 - x0 > innerMin) innerLen += x1 - x0;
      }
      if (b - a > longLen && innerLen > (b - a) * frac(X.innerCoverMax.value)) continue;
      pieces.push({ b: c.b, th: buckets[c.b].th, c: (L[c.i].c + L[c.j].c) / 2, s0: a, s1: b, t: matchPeak(c.t)! });
      usedUp.set(ku, [...(usedUp.get(ku) ?? []), [a, b]]);
      usedDown.set(kd, [...(usedDown.get(kd) ?? []), [a, b]]);
    }
  }
  return { pieces, peaks };
}

/** هل يعبر جدار غير موازٍ الفجوة؟ (التقاء T أو تقاطع — ليست فتحة) */
function gapCrossed(p: { th: number; c: number; t: number }, g0: number, g1: number, all: Piece[], x: Ctx) {
  const A = at(p.th, p.c, g0);
  const B = at(p.th, p.c, g1);
  const mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
  const joinGap = x.u(x.X.joinGap.value);
  for (const q of all) {
    if (Math.abs(Math.sin(q.th - p.th)) < x.X.crossSin.value) continue;
    const qa = at(q.th, q.c, q.s0);
    const qb = at(q.th, q.c, q.s1);
    const reach = p.t / 2 + q.t / 2 + joinGap;
    if (distToSegment(mid, qa, qb) <= q.t / 2 + (dist(A, B) / 2) * x.X.crossReach.value) return true;
    if (Math.min(distToSegment(qa, A, B), distToSegment(qb, A, B)) <= reach) return true;
  }
  return false;
}

/** دمج الشرائط المتسامتة (نفس الحزمة والمحور والسماكة) إلى جدران بفجواتها */
export function assembleWalls(pieces: Piece[], x: Ctx): RawWall[] {
  const { X, u } = x;
  const maxGap = u(X.maxOpening.value);
  const joinGap = u(X.pieceJoinGap.value);
  const sorted = [...pieces].sort((a, b) => a.b - b.b || a.c - b.c || a.s0 - b.s0);
  const used = new Set<Piece>();
  const walls: RawWall[] = [];
  for (const p of sorted) {
    if (used.has(p)) continue;
    const g: Piece[] = [p];
    used.add(p);
    for (const q of sorted) {
      if (used.has(q) || q.b !== p.b) continue;
      if (Math.abs(q.c - p.c) > p.t * X.axisTolRatio.value || Math.abs(q.t - p.t) > p.t * X.thickTolRatio.value) continue;
      g.push(q);
      used.add(q);
    }
    g.sort((a, b) => a.s0 - b.s0);
    const start = (q: Piece): RawWall => ({ b: q.b, th: q.th, c: q.c, s0: q.s0, s1: q.s1, t: q.t, gaps: [], pieces: 1 });
    let cur = start(g[0]);
    for (let i = 1; i < g.length; i++) {
      const q = g[i];
      const gap = q.s0 - cur.s1;
      if (gap <= joinGap) {
        cur.s1 = Math.max(cur.s1, q.s1);
        cur.pieces++;
        continue;
      }
      if (gap <= maxGap) {
        if (!gapCrossed(cur, cur.s1, q.s0, pieces, x)) cur.gaps.push({ s0: cur.s1, s1: q.s0 });
        cur.s1 = Math.max(cur.s1, q.s1);
        cur.pieces++;
        continue;
      }
      walls.push(cur);
      cur = start(q);
    }
    walls.push(cur);
  }
  return walls.filter((w) => w.s1 - w.s0 >= u(X.minWallLen.value));
}

/**
 * شريط داخل شريط جدار آخر (خطا زجاج الشباك مثلاً يشكلان «جداراً» رقيقاً داخل الجدار) يُحذف،
 * ويُعاد مداه كدليل على شباك في الجدار الحاوي.
 */
export function dropContained(walls: RawWall[], x: Ctx) {
  const tol = x.u(x.X.collinearTol.value);
  const keep: RawWall[] = [];
  const evidence = new Map<RawWall, [number, number][]>();
  const byThickness = [...walls].sort((a, b) => b.t - a.t);
  for (const w of byThickness) {
    const host = keep.find((h) => h.b === w.b && h.t > w.t && Math.abs(w.c - h.c) + w.t / 2 <= h.t / 2 + tol && w.s0 >= h.s0 - tol && w.s1 <= h.s1 + tol);
    if (host) evidence.set(host, [...(evidence.get(host) ?? []), [w.s0, w.s1]]);
    else keep.push(w);
  }
  return { walls: keep, evidence };
}

export type Joined = RawWall & {
  /** طرفا المحور بعد الوصل بمحور الجدار المتصل (للحساب) */
  a: Pt;
  bEnd: Pt;
  /** امتداد الشريط حتى الوجه البعيد للجدار المتصل (لإغلاق الغرف) */
  band: [Pt, Pt];
  /** هل كل طرف متصل بجدار أو عمود */
  joined: [boolean, boolean];
};

/** وصل أطراف الجدران: كل طرف يمتد إلى محور الجدار المتعامد الذي ينتهي عند وجهه، أو مركز العمود */
export function joinWalls(walls: RawWall[], columns: { c: Pt; w: number; d: number }[], x: Ctx): Joined[] {
  const { X, u } = x;
  const joinGap = u(X.joinGap.value);
  return walls.map((w) => {
    const ends: { s: number; sign: number }[] = [
      { s: w.s0, sign: -1 },
      { s: w.s1, sign: 1 },
    ];
    const res = ends.map(({ s, sign }) => {
      const E = at(w.th, w.c, s);
      const ux = Math.cos(w.th) * sign;
      const uy = Math.sin(w.th) * sign;
      let best: { axis: number; face: number } | null = null;
      for (const q of walls) {
        if (q === w) continue;
        const sin = Math.abs(Math.sin(q.th - w.th));
        if (sin < X.crossSin.value) continue;
        const nx = -Math.sin(q.th);
        const ny = Math.cos(q.th);
        const sd = nx * E.x + ny * E.y - q.c;
        const rate = nx * ux + ny * uy;
        if (Math.abs(rate) < X.crossSin.value) continue;
        const ext = -sd / rate;
        if (ext < -joinGap || ext > (q.t / 2 + joinGap) / Math.abs(rate)) continue;
        // موقع الالتقاء ضمن امتداد الجدار الآخر
        const P = { x: E.x + ux * ext, y: E.y + uy * ext };
        const sq = Math.cos(q.th) * P.x + Math.sin(q.th) * P.y;
        if (sq < q.s0 - w.t / 2 - joinGap || sq > q.s1 + w.t / 2 + joinGap) continue;
        const face = ext + q.t / 2 / Math.abs(rate);
        if (!best || ext < best.axis) best = { axis: Math.max(0, ext), face };
      }
      if (!best) {
        for (const col of columns) {
          const half = Math.max(col.w, col.d) / 2;
          const toC = (col.c.x - E.x) * ux + (col.c.y - E.y) * uy;
          const off = Math.abs(-(col.c.x - E.x) * uy + (col.c.y - E.y) * ux);
          if (toC >= -joinGap && toC <= half + joinGap && off <= half) best = { axis: Math.max(0, toC), face: toC + half };
        }
      }
      return best;
    });
    const s0 = w.s0 - (res[0]?.axis ?? 0);
    const s1 = w.s1 + (res[1]?.axis ?? 0);
    const b0 = w.s0 - (res[0]?.face ?? 0);
    const b1 = w.s1 + (res[1]?.face ?? 0);
    return { ...w, a: at(w.th, w.c, s0), bEnd: at(w.th, w.c, s1), band: [at(w.th, w.c, b0), at(w.th, w.c, b1)], joined: [!!res[0], !!res[1]] };
  });
}


/**
 * إغلاق فتحات المرور (ديسمبر 2026): كثير من المخططات ترسم الباب فجوةً بلا رمز بين طرف جدار حر وجدار آخر،
 * فتندمج الغرف المتجاورة في فضاء واحد. لكل طرف غير متصل: يُمد محوره حتى أول جدار يقطعه ضمن passageMax،
 * ويُضاف «شريط إغلاق» بالسماكة نفسها يُستخدم لفصل الغرف فقط — لا يدخل البناء ولا الطابوق،
 * وطوله يُطرح من جدران الغرفة (بياض، صبغ، وزرة) لأنه فتحة لا جدار.
 */
export type Closure = { a: Pt; b: Pt; t: number; len: number };

export function closePassages(walls: Joined[], x: Ctx): Closure[] {
  const { X, u } = x;
  const maxGap = u(X.passageMax.value);
  const joinGap = u(X.joinGap.value);
  const out: Closure[] = [];
  for (const w of walls) {
    ([0, 1] as const).forEach((k) => {
      if (w.joined[k]) return;
      const sign = k === 0 ? -1 : 1;
      const E = k === 0 ? w.a : w.bEnd;
      const ux = Math.cos(w.th) * sign;
      const uy = Math.sin(w.th) * sign;
      let best: { ext: number; face: number; near: number } | null = null;
      for (const q of walls) {
        if (q === w) continue;
        const sin = Math.abs(Math.sin(q.th - w.th));
        if (sin < X.crossSin.value) continue;
        const nx = -Math.sin(q.th);
        const ny = Math.cos(q.th);
        const sd = nx * E.x + ny * E.y - q.c;
        const rate = nx * ux + ny * uy;
        if (Math.abs(rate) < X.crossSin.value) continue;
        const ext = -sd / rate;
        const near = ext - q.t / 2 / Math.abs(rate);
        if (near <= joinGap || near > maxGap) continue;
        const P = { x: E.x + ux * ext, y: E.y + uy * ext };
        const sq = Math.cos(q.th) * P.x + Math.sin(q.th) * P.y;
        const qa = Math.min(dot(q.a, q.th), dot(q.bEnd, q.th));
        const qb = Math.max(dot(q.a, q.th), dot(q.bEnd, q.th));
        if (sq < qa - q.t / 2 || sq > qb + q.t / 2) continue;
        if (!best || ext < best.ext) best = { ext, face: ext + q.t / 2 / Math.abs(rate), near };
      }
      if (!best) {
        // طرفان حرّان لجدارين متوازيين متقابلين تقريباً على امتداد واحد (فتحة كراج أو مدخل بين جدارين مختلفي السماكة)
        let par: { q: Joined; F: Pt; along: number } | null = null;
        for (const q of walls) {
          if (q === w || angleDiff(q.th, w.th) > 0.05) continue;
          ([0, 1] as const).forEach((kq) => {
            if (q.joined[kq]) return;
            const F = kq === 0 ? q.a : q.bEnd;
            const along = (F.x - E.x) * ux + (F.y - E.y) * uy;
            const lateral = Math.abs(-(F.x - E.x) * uy + (F.y - E.y) * ux);
            if (along <= joinGap || along > u(X.maxOpening.value) || lateral > (w.t + q.t) / 2) return;
            if (!par || along < par.along) par = { q, F, along };
          });
        }
        const P = par as { q: Joined; F: Pt; along: number } | null;
        if (!P) return;
        const t = Math.max(w.t, P.q.t);
        const a = { x: E.x, y: E.y };
        const b = { x: E.x + ux * P.along, y: E.y + uy * P.along };
        if (out.some((c) => Math.min(dist(c.a, a) + dist(c.b, b), dist(c.a, b) + dist(c.b, a)) < t * 2)) return;
        out.push({ a, b, t, len: P.along });
        return;
      }
      const a = { x: E.x, y: E.y };
      const b = { x: E.x + ux * best.face, y: E.y + uy * best.face };
      // لا تكرار: إغلاق مطابق تقريباً لإغلاق موجود (طرفان متقابلان يغلقان الفجوة نفسها)
      if (out.some((c) => Math.min(dist(c.a, a) + dist(c.b, b), dist(c.a, b) + dist(c.b, a)) < w.t * 2)) return;
      out.push({ a, b, t: w.t, len: best.near });
    });
  }
  return out;
}

const dot = (p: Pt, th: number) => Math.cos(th) * p.x + Math.sin(th) * p.y;
