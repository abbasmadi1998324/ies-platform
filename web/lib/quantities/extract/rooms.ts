import Coordinate from "jsts/org/locationtech/jts/geom/Coordinate.js";
import GeometryFactory from "jsts/org/locationtech/jts/geom/GeometryFactory.js";
import PrecisionModel from "jsts/org/locationtech/jts/geom/PrecisionModel.js";
import UnaryUnionOp from "jsts/org/locationtech/jts/operation/union/UnaryUnionOp.js";
import { area, centroid, pointInPolygon } from "@/lib/plan/geom";
import type { Pt } from "@/lib/plan/types";
import type { Ctx } from "./lines";

/**
 * الغرف والبصمة من اتحاد أشرطة الجدران والأعمدة (jsts):
 *  - الحلقات الداخلية (الثقوب) للاتحاد = الفضاءات المغلقة بالوجه الداخلي للجدران ⇐ غرف بمساحاتها الصافية.
 *  - الحلقة الخارجية لأكبر مضلع = البصمة الخارجية للمبنى (الوجه الخارجي للجدران الخارجية).
 * أشرطة الجدران تشمل الفتحات (الشريط يمتد عبر الفجوة)، فتنغلق الغرف عند الأبواب.
 */

type JGeom = {
  getGeometryType(): string;
  getNumGeometries(): number;
  getGeometryN(n: number): JGeom;
  getArea(): number;
  getExteriorRing(): JRing;
  getNumInteriorRing(): number;
  getInteriorRingN(n: number): JRing;
};
type JRing = { getCoordinates(): { x: number; y: number }[] };

const ringPts = (r: JRing): Pt[] => {
  const c = r.getCoordinates().map((p) => ({ x: p.x, y: p.y }));
  return c.length > 1 && c[0].x === c[c.length - 1].x && c[0].y === c[c.length - 1].y ? c.slice(0, -1) : c;
};

export type Shell = { outer: Pt[]; holes: Pt[][]; area: number };

export function unionShells(polys: Pt[][], x: Ctx): Shell[] {
  if (!polys.length) return [];
  const gf = new GeometryFactory(new PrecisionModel(1 / x.u(x.X.unionGrid.value)));
  const geoms = polys
    .filter((p) => p.length > 2 && area(p) > 0)
    .map((p) => {
      const cs = [...p, p[0]].map((q) => new Coordinate(q.x, q.y));
      return gf.createPolygon(cs);
    });
  const u = UnaryUnionOp.union(gf.createGeometryCollection(geoms)) as JGeom;
  const out: Shell[] = [];
  const n = u.getNumGeometries();
  for (let i = 0; i < n; i++) {
    const g = u.getGeometryN(i);
    if (g.getGeometryType() !== "Polygon") continue;
    const holes: Pt[][] = [];
    for (let k = 0; k < g.getNumInteriorRing(); k++) holes.push(ringPts(g.getInteriorRingN(k)));
    out.push({ outer: ringPts(g.getExteriorRing()), holes, area: g.getArea() });
  }
  return out.sort((a, b) => b.area - a.area);
}

/** مستطيل شريط حول محور a→b بنصف سماكة h */
export function bandRect(a: Pt, b: Pt, t: number): Pt[] {
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = (-(b.y - a.y) / L) * (t / 2);
  const ny = ((b.x - a.x) / L) * (t / 2);
  return [
    { x: a.x + nx, y: a.y + ny },
    { x: b.x + nx, y: b.y + ny },
    { x: b.x - nx, y: b.y - ny },
    { x: a.x - nx, y: a.y - ny },
  ];
}

/** نقطة داخلية مضمونة للمضلع (للتسمية): المركز إن وقع داخله، وإلا أقرب نقطة شبكية داخلية */
export function labelPoint(poly: Pt[]): Pt {
  const c = centroid(poly);
  if (pointInPolygon(c, poly)) return c;
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0;
  const h = Math.max(...ys) - y0;
  const n = poly.length * 2;
  let best: Pt | null = null;
  let bd = Infinity;
  for (let i = 1; i < n; i++)
    for (let j = 1; j < n; j++) {
      const p = { x: x0 + (w * i) / n, y: y0 + (h * j) / n };
      if (!pointInPolygon(p, poly)) continue;
      const dd = Math.hypot(p.x - c.x, p.y - c.y);
      if (dd < bd) {
        bd = dd;
        best = p;
      }
    }
  return best ?? c;
}
