import { frac } from "../core";
import { angleDiff, dist } from "@/lib/plan/geom";
import type { Arc, BlockRef, Pt } from "@/lib/plan/types";
import { at, type Bucket, cOf, type Ctx, covered, mergeIntervals, sOf } from "./lines";
import type { Joined } from "./walls";

/**
 * الفتحات في الجدران:
 *  - فجوة بين جزأين من جدار ⇐ باب (قوس دوران أو بلوك باب)، شباك (خطوط زجاج تعبر الفجوة أو بلوك شباك)،
 *    باب مستنتج من العرض فقط، أو فتحة مفتوحة.
 *  - خطوط زجاج داخل شريط جدار متصل الوجهين ⇐ شباك.
 * الثقة من نوع الدليل (cfg.extract.conf*).
 */

export type OpeningKind = "door" | "window" | "opening";
export type RawOpening = {
  wall: number;
  s0: number;
  s1: number;
  type: OpeningKind;
  conf: number;
  evidence: string;
  center: Pt;
};

export const DOOR_BLOCK = /door|باب|ابواب|أبواب|flush|swing|sliding.?door|^d\d|_d\d/i;
export const WINDOW_BLOCK = /window|شباك|شبابيك|casement|awning|^w\d|_w\d|glaz/i;

/** خطوط داخل شريط الجدار (لا على وجهيه) بإحداثيات الجدار، مع بُعد كل خط عن المحور */
function innerLines(w: Joined, all: Bucket[], x: Ctx): { a: number; b: number; c: number }[] {
  const tol = x.u(x.X.collinearTol.value);
  const minLen = x.u(x.X.innerMinLen.value);
  const out: { a: number; b: number; c: number }[] = [];
  for (const bk of all) {
    if (angleDiff(bk.th, w.th) > x.X.angleTol.value) continue;
    for (const l of bk.lines) {
      for (const s of l.segs) {
        const c = (cOf(w.th, s.a) + cOf(w.th, s.b)) / 2;
        if (Math.abs(c - w.c) >= w.t / 2 - tol) continue;
        const k0 = sOf(w.th, s.a);
        const k1 = sOf(w.th, s.b);
        const a = Math.min(k0, k1);
        const b = Math.max(k0, k1);
        if (b - a >= minLen) out.push({ a, b, c: c - w.c });
      }
    }
  }
  return out;
}

/**
 * مدى الزجاج داخل جدار متصل: خط داخلي واحد قد يكون حافة أثاث ملاصق (خزانة، وحدة تلفزيون، كاونتر) أو خطاً وسطياً للجدار،
 * أما الشباك فيُرسم بخطين متوازيين على الأقل. نقبل المدى الذي يغطيه خطان بإزاحتين مختلفتين.
 */
function multiLine(lines: { a: number; b: number; c: number }[], t: number): [number, number][] {
  const out: [number, number][] = [];
  for (const l of lines) {
    for (const m of lines) {
      if (m === l || Math.abs(m.c - l.c) < t * 0.15) continue;
      const a = Math.max(l.a, m.a);
      const b = Math.min(l.b, m.b);
      if (b - a >= 0.7 * Math.min(l.b - l.a, m.b - m.a)) out.push([a, b]);
    }
  }
  return out;
}

function classifyGap(A: Pt, B: Pt, t: number, glass: number, x: Ctx, arcs: Arc[], blocks: BlockRef[]): Pick<RawOpening, "type" | "conf" | "evidence"> {
  const { X, u, mpu } = x;
  const g = dist(A, B);
  const hinge = t + u(X.hingeTol.value);
  const doorArcs = arcs.filter((a) => a.r >= g * X.doorArcMin.value && a.r <= g * X.doorArcMax.value && (dist(a.c, A) <= hinge || dist(a.c, B) <= hinge));
  if (doorArcs.length) return { type: "door", conf: X.confDoorArc.value, evidence: doorArcs.length > 1 ? "قوسا دوران (باب بدرفتين)" : "قوس دوران الباب" };
  const mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
  for (const b of blocks) {
    if (mid.x < b.bbox.x0 - t || mid.x > b.bbox.x1 + t || mid.y < b.bbox.y0 - t || mid.y > b.bbox.y1 + t) continue;
    if (DOOR_BLOCK.test(b.name)) return { type: "door", conf: X.confBlock.value, evidence: `بلوك «${b.name}»` };
    if (WINDOW_BLOCK.test(b.name)) return { type: "window", conf: X.confBlock.value, evidence: `بلوك «${b.name}»` };
  }
  if (glass >= frac(X.glassCover.value)) return { type: "window", conf: X.confGlass.value, evidence: "خطوط زجاج تعبر الفتحة" };
  const gm = g * mpu;
  if (gm >= X.doorWidthMin.value && gm <= X.doorWidthMax.value) return { type: "door", conf: X.confDoorWidth.value, evidence: "فجوة بعرض باب دون رمز دوران" };
  return { type: "opening", conf: X.confGap.value, evidence: "فجوة في الجدار دون رمز باب أو شباك" };
}

export function findOpenings(walls: Joined[], all: Bucket[], evidence: Map<number, [number, number][]>, x: Ctx): RawOpening[] {
  const { X, u, d } = x;
  const out: RawOpening[] = [];
  walls.forEach((w, wi) => {
    const lines = innerLines(w, all, x);
    const inner = mergeIntervals([...lines.map((l): [number, number] => [l.a, l.b]), ...(evidence.get(wi) ?? [])], u(X.mergeGap.value));
    const glassInner = mergeIntervals([...multiLine(lines, w.t), ...(evidence.get(wi) ?? [])], u(X.mergeGap.value));
    for (const g of w.gaps) {
      const A = at(w.th, w.c, g.s0);
      const B = at(w.th, w.c, g.s1);
      const glass = covered(inner, g.s0, g.s1) / (g.s1 - g.s0);
      out.push({ wall: wi, s0: g.s0, s1: g.s1, center: at(w.th, w.c, (g.s0 + g.s1) / 2), ...classifyGap(A, B, w.t, glass, x, d.arcs, d.blocks) });
    }
    // شبابيك في جدار متصل الوجهين: خطوط زجاج خارج الفجوات
    const len = w.s1 - w.s0;
    for (const [a, b] of glassInner) {
      if (w.gaps.some((g) => a < g.s1 && b > g.s0)) continue;
      const wm = (b - a) * x.mpu;
      if (wm < X.windowMin.value || wm > X.windowMax.value || b - a > len * frac(X.innerCoverMax.value)) continue;
      out.push({ wall: wi, s0: a, s1: b, center: at(w.th, w.c, (a + b) / 2), type: "window", conf: X.confGlass.value, evidence: "خطوط زجاج داخل الجدار" });
    }
  });
  return out;
}
