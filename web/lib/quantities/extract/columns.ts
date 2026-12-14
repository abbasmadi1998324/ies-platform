import { frac } from "../core";
import { angleDiff, dist, lineAngle } from "@/lib/plan/geom";
import type { Pt, Seg } from "@/lib/plan/types";
import { at, cOf, type Ctx, sOf } from "./lines";

/**
 * الأعمدة: أشكال مستطيلة صغيرة مهشّرة/مملوءة، أو على طبقة أعمدة في CAD.
 * الخطوط تُجمع في مكوّنات متصلة (أطراف مشتركة)، ويُقبل المكوّن إذا كان محيطه مستطيلاً
 * (خطوطه تغطي معظم محيط مستطيله) وضلعاه ضمن مدى أبعاد الأعمدة.
 */

export const COLUMN_LAYER = /colu|col\b|^c-|عمود|اعمده|أعمدة|اعمدة/i;

export type RawColumn = { c: Pt; w: number; d: number; corners: Pt[]; segs: Seg[]; evidence: string };

function components(segs: Seg[], tol: number): Seg[][] {
  const parent = segs.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const grid = new Map<string, number[]>();
  const keyOf = (p: Pt) => `${Math.round(p.x / tol)},${Math.round(p.y / tol)}`;
  segs.forEach((s, i) => {
    for (const p of [s.a, s.b]) {
      const k = keyOf(p);
      const list = grid.get(k);
      if (list) {
        for (const j of list) parent[find(i)] = find(j);
        list.push(i);
      } else grid.set(k, [i]);
    }
  });
  const groups = new Map<number, Seg[]>();
  segs.forEach((s, i) => {
    const r = find(i);
    const g = groups.get(r);
    if (g) g.push(s);
    else groups.set(r, [s]);
  });
  return [...groups.values()];
}

/** طول خطوط المكوّن الواقعة على أضلاع مستطيله المحيط (باتجاه th) ÷ محيط المستطيل */
function rectCoverage(g: Seg[], th: number, r: { s0: number; s1: number; c0: number; c1: number }, x: Ctx) {
  const tol = x.u(x.X.collinearTol.value);
  const near = (v: number, a: number, b: number) => Math.abs(v - a) <= tol || Math.abs(v - b) <= tol;
  let on = 0;
  for (const s of g) {
    const a = lineAngle(s.a, s.b);
    const along = angleDiff(a, th) <= x.X.angleTol.value;
    const across = angleDiff(a, th + Math.PI / 2) <= x.X.angleTol.value;
    if (along && near(cOf(th, s.a), r.c0, r.c1) && near(cOf(th, s.b), r.c0, r.c1)) on += dist(s.a, s.b);
    else if (across && near(sOf(th, s.a), r.s0, r.s1) && near(sOf(th, s.b), r.s0, r.s1)) on += dist(s.a, s.b);
  }
  const per = (r.s1 - r.s0 + (r.c1 - r.c0)) * 2;
  return per > 0 ? on / per : 0;
}

export function findColumns(segs: Seg[], filledWalls: boolean, x: Ctx): { columns: RawColumn[]; warnings: string[] } {
  const { X, u, mpu } = x;
  const tol = u(X.collinearTol.value);
  const warnings: string[] = [];
  const pools: { segs: Seg[]; evidence: string }[] = [{ segs: segs.filter((s) => s.layer && COLUMN_LAYER.test(s.layer)), evidence: "على طبقة الأعمدة" }];
  if (filledWalls) warnings.push("الجدران في هذا المخطط مملوءة (مهشّرة)، فلا يمكن تمييز الأعمدة عنها بالتهشير: أضف الأعمدة يدوياً أو تأكد منها.");
  else pools.push({ segs: segs.filter((s) => s.fill && !(s.layer && COLUMN_LAYER.test(s.layer))), evidence: "شكل مستطيل مهشّر" });
  const out: RawColumn[] = [];
  for (const pool of pools) {
    for (const g of components(pool.segs, tol)) {
      // اتجاه المستطيل من أطول ضلع (العمود قد يكون مدوّراً مع المسقط)
      const longest = g.reduce((m, s) => (dist(s.a, s.b) > dist(m.a, m.b) ? s : m), g[0]);
      const th = lineAngle(longest.a, longest.b);
      const pts = g.flatMap((s) => [s.a, s.b]);
      const ss = pts.map((p) => sOf(th, p));
      const cs = pts.map((p) => cOf(th, p));
      const r = { s0: Math.min(...ss), s1: Math.max(...ss), c0: Math.min(...cs), c1: Math.max(...cs) };
      const w = (r.s1 - r.s0) * mpu;
      const d = (r.c1 - r.c0) * mpu;
      if (Math.min(w, d) < X.columnMin.value || Math.max(w, d) > X.columnMax.value) continue;
      if (rectCoverage(g, th, r, x) < frac(X.columnRectFill.value)) continue;
      const c = at(th, (r.c0 + r.c1) / 2, (r.s0 + r.s1) / 2);
      if (out.some((o) => dist(o.c, c) <= tol)) continue;
      const corners = [at(th, r.c0, r.s0), at(th, r.c0, r.s1), at(th, r.c1, r.s1), at(th, r.c1, r.s0)];
      out.push({ c, w: r.s1 - r.s0, d: r.c1 - r.c0, corners, segs: g, evidence: pool.evidence });
    }
  }
  return { columns: out, warnings };
}
