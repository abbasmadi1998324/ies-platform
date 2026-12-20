import Coordinate from "jsts/org/locationtech/jts/geom/Coordinate.js";
import GeometryFactory from "jsts/org/locationtech/jts/geom/GeometryFactory.js";
import PrecisionModel from "jsts/org/locationtech/jts/geom/PrecisionModel.js";
import BufferOp from "jsts/org/locationtech/jts/operation/buffer/BufferOp.js";
import BufferParameters from "jsts/org/locationtech/jts/operation/buffer/BufferParameters.js";
import UnaryUnionOp from "jsts/org/locationtech/jts/operation/union/UnaryUnionOp.js";
import { area } from "./geom";
import type { Pt, QModel, QRoom } from "./model";
import { user } from "./workbench";

/**
 * دمج غرفتين قسّمهما خط ليس جداراً (حافة دولاب، خط أرضية الحمام، حوض زرع...).
 * الطريقة: تمديد كل مضلع بنصف الفجوة بينهما ⇐ اتحاد ⇐ تقليص بالمقدار نفسه، فتلتحم الغرفتان عبر الخط
 * وتبقى بقية الحدود في مكانها (بانحراف لا يتجاوز دقة الشبكة). المساحة الناتجة تُعرض للمستخدم للتحقق.
 * يُحمَّل عند الحاجة فقط (jsts كبيرة) من شاشة التصحيح.
 */

type JGeom = {
  getGeometryType(): string;
  getNumGeometries(): number;
  getGeometryN(n: number): JGeom;
  getArea(): number;
  getExteriorRing(): { getCoordinates(): { x: number; y: number }[] };
};

/** أقصى فجوة تُسدّ بين الغرفتين (م): أعرض من أي خط أثاث، وأضيق من أنحف جدار حقيقي يُترك عادة */
export const MERGE_MAX_GAP = 0.35;
/** دقة الشبكة (م) */
const GRID = 0.001;

export function mergeRoomPolygons(a: Pt[], b: Pt[], gap = MERGE_MAX_GAP): Pt[] | null {
  const gf = new GeometryFactory(new PrecisionModel(1 / GRID));
  const poly = (p: Pt[]) => gf.createPolygon([...p, p[0]].map((q) => new Coordinate(q.x, q.y)));
  const r = gap / 2;
  // انضمام حاد (mitre) حتى لا تُدوَّر الأركان القائمة
  const bp = new BufferParameters();
  bp.setJoinStyle(BufferParameters.JOIN_MITRE);
  bp.setMitreLimit(10);
  const grow = (g: unknown, d: number) => (BufferOp as unknown as { bufferOp(g: unknown, d: number, p: unknown): JGeom }).bufferOp(g, d, bp);
  const u = UnaryUnionOp.union(gf.createGeometryCollection([grow(poly(a), r), grow(poly(b), r)])) as unknown as JGeom;
  if (u.getGeometryType() !== "Polygon") return null; // الغرفتان غير متلاصقتين
  const back = grow(u, -r);
  const g = back.getGeometryType() === "Polygon" ? back : back.getNumGeometries() ? back.getGeometryN(0) : null;
  if (!g || g.getGeometryType() !== "Polygon") return null;
  const c = g.getExteriorRing().getCoordinates().map((p) => ({ x: Math.round(p.x / GRID) * GRID, y: Math.round(p.y / GRID) * GRID }));
  const ring = c.length > 1 && c[0].x === c[c.length - 1].x && c[0].y === c[c.length - 1].y ? c.slice(0, -1) : c;
  return ring.length >= 3 ? ring : null;
}

/** دمج الغرفة b في a داخل النموذج: الاسم والنوع من الأكبر، الفتحات اتحاد الاثنين، والمصدر «أدخلها المستخدم» */
export function mergeRooms(m: QModel, aId: string, bId: string): { model: QModel; error?: string } {
  const a = m.rooms.find((r) => r.id === aId);
  const b = m.rooms.find((r) => r.id === bId);
  if (!a || !b || a === b) return { model: m, error: "اختر غرفتين مختلفتين." };
  const poly = mergeRoomPolygons(a.polygon, b.polygon);
  if (!poly) return { model: m, error: "الغرفتان غير متلاصقتين (بينهما جدار أو مسافة أكبر من 35 سم)، فلا تُدمجان." };
  const big = area(a.polygon) >= area(b.polygon) ? a : b;
  const merged: QRoom = {
    ...big,
    id: a.id,
    polygon: poly,
    openingIds: [...new Set([...a.openingIds, ...b.openingIds])],
    openLen: (a.openLen ?? 0) + (b.openLen ?? 0),
    geo: user(true as const),
  };
  return { model: { ...m, rooms: m.rooms.filter((r) => r.id !== b.id).map((r) => (r.id === a.id ? merged : r)) } };
}
