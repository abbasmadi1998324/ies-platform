import type { QConfig } from "@/config/quantities";
import { dist, lineAngle } from "@/lib/plan/geom";
import type { Drawing, Pt, Seg } from "@/lib/plan/types";

/**
 * تحضير خطوط الرسم للاستخراج — بوحدات الرسم.
 * كل خط يُعبَّر عنه بزاوية th ∈ [0, π) ومسافة عمودية c عن الأصل ومدى s0..s1 على اتجاهه،
 * فتصبح الخطوط المتوازية في «حزمة» واحدة مرتبة حسب c، والمتسامتة منها تُدمج.
 */

export type Ctx = {
  d: Drawing;
  /** متر لكل وحدة رسم */
  mpu: number;
  cfg: QConfig;
  X: QConfig["extract"];
  /** تحويل طول من المتر إلى وحدات الرسم */
  u: (meters: number) => number;
};

export const makeCtx = (d: Drawing, mpu: number, cfg: QConfig): Ctx => ({ d, mpu, cfg, X: cfg.extract, u: (m) => m / mpu });

export type Line = { th: number; c: number; s0: number; s1: number; segs: Seg[] };
export type Bucket = { th: number; lines: Line[] };

export const dirOf = (th: number): Pt => ({ x: Math.cos(th), y: Math.sin(th) });
export const nrmOf = (th: number): Pt => ({ x: -Math.sin(th), y: Math.cos(th) });
/** نقطة من إحداثيات الحزمة (c عمودي، s على الاتجاه) */
export const at = (th: number, c: number, s: number): Pt => {
  const d = dirOf(th);
  const n = nrmOf(th);
  return { x: d.x * s + n.x * c, y: d.y * s + n.y * c };
};
export const sOf = (th: number, p: Pt) => {
  const d = dirOf(th);
  return d.x * p.x + d.y * p.y;
};
export const cOf = (th: number, p: Pt) => {
  const n = nrmOf(th);
  return n.x * p.x + n.y * p.y;
};

/** طبقات CAD التي لا تحوي جدراناً */
export const NON_WALL_LAYER = /dim|بعد|ابعاد|أبعاد|text|نص|furn|اثاث|أثاث|grid|محاور|axis|hatch|تهشير|defpoint|title|frame|اطار|إطار|sanit|صحي|elec|كهرب|stair|درج|door|باب|ابواب|window|شباك|شبابيك/i;

export function toLine(s: Seg): Line {
  const th = lineAngle(s.a, s.b);
  const ka = sOf(th, s.a);
  const kb = sOf(th, s.b);
  return { th, c: (cOf(th, s.a) + cOf(th, s.b)) / 2, s0: Math.min(ka, kb), s1: Math.max(ka, kb), segs: [s] };
}

/** تجميع الخطوط حسب الزاوية ثم دمج المتسامت المتلاصق */
export function bucketLines(segs: Seg[], x: Ctx): Bucket[] {
  const { X, u } = x;
  const minLen = u(X.minLineLen.value);
  const lines = segs.filter((s) => dist(s.a, s.b) >= minLen).map(toLine);
  const tolA = X.angleTol.value;
  const sorted = [...lines].sort((a, b) => a.th - b.th);
  const groups: Line[][] = [];
  for (const l of sorted) {
    const last = groups[groups.length - 1];
    if (last && l.th - last[last.length - 1].th <= tolA) last.push(l);
    else groups.push([l]);
  }
  // الزاوية قرب π هي نفسها قرب 0
  if (groups.length > 1) {
    const first = groups[0];
    const last = groups[groups.length - 1];
    if (first[0].th + Math.PI - last[last.length - 1].th <= tolA) {
      first.push(...last);
      groups.pop();
    }
  }
  const epsC = u(X.collinearTol.value);
  const gapS = u(X.mergeGap.value);
  const out: Bucket[] = [];
  for (const g of groups) {
    // زاوية الحزمة: متوسط موزون بالطول (بعد طي الزوايا القريبة من π إلى قرب 0)
    const ref = g[0].th;
    let sw = 0;
    let st = 0;
    for (const l of g) {
      const w = l.s1 - l.s0;
      const t = l.th - ref > Math.PI / 2 ? l.th - Math.PI : l.th;
      sw += w;
      st += t * w;
    }
    let th = st / (sw || 1);
    if (th < 0) th += Math.PI;
    const proj = g.map((l) => {
      const pts = l.segs.flatMap((s) => [s.a, s.b]);
      const ks = pts.map((p) => sOf(th, p));
      const cs = pts.map((p) => cOf(th, p));
      return { th, c: cs.reduce((s, v) => s + v, 0) / cs.length, s0: Math.min(...ks), s1: Math.max(...ks), segs: l.segs };
    });
    proj.sort((a, b) => a.c - b.c);
    const merged: Line[] = [];
    let cluster: Line[] = [];
    const flush = () => {
      if (!cluster.length) return;
      cluster.sort((a, b) => a.s0 - b.s0);
      let cur: Line = { ...cluster[0], segs: [...cluster[0].segs] };
      let cw = cur.c * (cur.s1 - cur.s0);
      let ww = cur.s1 - cur.s0;
      for (let i = 1; i < cluster.length; i++) {
        const l = cluster[i];
        if (l.s0 <= cur.s1 + gapS) {
          cur.s1 = Math.max(cur.s1, l.s1);
          cur.segs.push(...l.segs);
          cw += l.c * (l.s1 - l.s0);
          ww += l.s1 - l.s0;
          cur.c = cw / (ww || 1);
        } else {
          merged.push(cur);
          cur = { ...l, segs: [...l.segs] };
          cw = cur.c * (cur.s1 - cur.s0);
          ww = cur.s1 - cur.s0;
        }
      }
      merged.push(cur);
      cluster = [];
    };
    for (const l of proj) {
      if (cluster.length && l.c - cluster[0].c > epsC) flush();
      cluster.push(l);
    }
    flush();
    out.push({ th, lines: merged.sort((a, b) => a.c - b.c) });
  }
  return out;
}

/** طرح مجالات من مجال */
export function subtract(iv: [number, number], used: [number, number][]): [number, number][] {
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

/** دمج مجالات متداخلة أو متقاربة */
export function mergeIntervals(iv: [number, number][], gap: number): [number, number][] {
  const s = [...iv].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [a, b] of s) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + gap) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

export const covered = (iv: [number, number][], a: number, b: number) => iv.reduce((s, [x0, x1]) => s + Math.max(0, Math.min(x1, b) - Math.max(x0, a)), 0);
