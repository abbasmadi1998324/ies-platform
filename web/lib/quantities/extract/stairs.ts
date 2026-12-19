import { frac } from "../core";
import { angleDiff } from "@/lib/plan/geom";
import type { Pt, Seg } from "@/lib/plan/types";
import { at, type Bucket, cOf, type Ctx, type Line, sOf } from "./lines";

/**
 * الدرج: خطوط متوازية متساوية الطول ومتساوية التباعد (النائمة) بعدد كافٍ.
 * تُستبعد شبكات التبليط: إذا قطعت المجموعةَ خطوطٌ متعامدة عديدة فهي شبكة لا درج.
 */

export type RawStair = { segs: Seg[]; steps: number; width: number; tread: number; th: number; c0: number; c1: number; s0: number; s1: number; corners: Pt[] };

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];

export function findStairs(buckets: Bucket[], x: Ctx): RawStair[] {
  const { X, u } = x;
  const out: RawStair[] = [];
  const tol = u(X.collinearTol.value);
  for (const bk of buckets) {
    const L = bk.lines.filter((l) => {
      const len = l.s1 - l.s0;
      return len >= u(X.stairWidthMin.value) && len <= u(X.stairWidthMax.value);
    });
    const used = new Set<Line>();
    for (let i = 0; i < L.length; i++) {
      if (used.has(L[i])) continue;
      const run: Line[] = [L[i]];
      let last = L[i];
      for (let j = i + 1; j < L.length; j++) {
        const l = L[j];
        const gap = l.c - last.c;
        if (gap < u(X.stairTreadMin.value)) continue;
        if (gap > u(X.stairTreadMax.value)) break;
        const spanTol = (run[0].s1 - run[0].s0) * frac(X.stairSpacingTol.value);
        const sameSpan = Math.abs(l.s0 - run[0].s0) <= spanTol && Math.abs(l.s1 - run[0].s1) <= spanTol;
        if (!sameSpan) continue;
        if (run.length > 1) {
          const prev = last.c - run[run.length - 2].c;
          if (Math.abs(gap - prev) / prev > frac(X.stairSpacingTol.value)) continue;
        }
        run.push(l);
        last = l;
      }
      if (run.length < X.stairMinSteps.value) continue;
      const s0 = median(run.map((l) => l.s0));
      const s1 = median(run.map((l) => l.s1));
      const c0 = run[0].c;
      const c1 = run[run.length - 1].c;
      // خطوط متعامدة تعبر داخل المجموعة (لا عند حافتيها) ⇐ شبكة تبليط
      let crossing = 0;
      for (const ob of buckets) {
        if (Math.sin(angleDiff(ob.th, bk.th)) < X.crossSin.value) continue;
        for (const l of ob.lines) {
          const p = at(ob.th, l.c, l.s0);
          const q = at(ob.th, l.c, l.s1);
          const sp = (sOf(bk.th, p) + sOf(bk.th, q)) / 2;
          const cp0 = Math.min(cOf(bk.th, p), cOf(bk.th, q));
          const cp1 = Math.max(cOf(bk.th, p), cOf(bk.th, q));
          // تُعد فقط الخطوط التي تعبر المجموعة كلها تقريباً (خطوط الشبكة)؛ مستطيل الدرج وسهمه وتهشير الجدران قصيرة
          const cover = (Math.min(cp1, c1) - Math.max(cp0, c0)) / Math.max(c1 - c0, tol);
          if (sp > s0 + tol && sp < s1 - tol && cover >= 0.8) crossing++;
        }
      }
      // الدرج يُرسم غالباً مع خط المسار وسهمه أو خط منتصف (حتى 3 خطوط عابرة)؛ شبكة التبليط تعبرها خطوط كثيرة
      if (crossing > 3) continue;
      run.forEach((l) => used.add(l));
      const spacing = median(run.slice(1).map((l, k) => l.c - run[k].c));
      out.push({
        segs: run.flatMap((l) => l.segs),
        steps: run.length,
        width: s1 - s0,
        tread: spacing,
        th: bk.th,
        c0,
        c1,
        s0,
        s1,
        corners: [at(bk.th, c0, s0), at(bk.th, c0, s1), at(bk.th, c1, s1), at(bk.th, c1, s0)],
      });
    }
  }
  return out;
}
