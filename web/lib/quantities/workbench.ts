import { area } from "./geom";
import type { Pt, QFooting, QModel, QStrip, QWall, V } from "./model";

/**
 * عمليات شاشة «حصر الكميات من المخطط» على النموذج — دوال صافية بلا واجهة، تُختبر وحدها.
 * كل قيمة يعدّلها المستخدم تُوسم «أدخلها المستخدم».
 */

export const user = <T>(v: T): V<T> => ({ v, src: "user", conf: null });

export type FoundationInput = {
  type: "" | "strip" | "isolated" | "raft";
  /** عرض الأساس الشريطي (م) */
  width?: number | null;
  /** سمك الأساس أو الحصيرة (م) */
  thickness?: number | null;
  /** عمق الحفر (م) */
  depth?: number | null;
  footings?: { count?: number | null; l?: number | null; w?: number | null; h?: number | null }[];
};

const ok = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

/** الأسس من مدخلات المستخدم: الشريطية تمتد تحت محاور الجدران المستخرجة، والحصيرة بمستطيل البصمة */
export function applyFoundation(m: QModel, f: FoundationInput): { model: QModel; missing: string[] } {
  const missing: string[] = [];
  const fnd = { ...m.foundations, strips: [] as QStrip[], footings: [] as QFooting[], raft: null as QModel["foundations"]["raft"] };
  if (ok(f.depth)) fnd.depth = user(f.depth);
  if (f.type === "strip") {
    fnd.type = user("strip");
    if (!ok(f.width)) missing.push("عرض الأساس الشريطي");
    if (!ok(f.thickness)) missing.push("سمك الأساس الشريطي");
    if (ok(f.width) && ok(f.thickness)) fnd.strips = m.walls.map((w) => ({ id: `f-${w.id}`, a: w.a, b: w.b, w: user(f.width!), d: user(f.thickness!), kind: "strip" as const }));
  } else if (f.type === "raft") {
    fnd.type = user("raft");
    if (!m.footprint) missing.push("حدود البناء من المخطط");
    if (!ok(f.thickness)) missing.push("سمك الحصيرة");
    if (m.footprint && ok(f.thickness)) {
      const xs = m.footprint.polygon.map((p) => p.x);
      const ys = m.footprint.polygon.map((p) => p.y);
      fnd.raft = { l: user(Math.max(...xs) - Math.min(...xs)), w: user(Math.max(...ys) - Math.min(...ys)), h: user(f.thickness) };
    }
  } else if (f.type === "isolated") {
    fnd.type = user("isolated");
    (f.footings ?? []).forEach((r, i) => {
      if (!ok(r.count) || !ok(r.l) || !ok(r.w) || !ok(r.h)) return void missing.push(`القاعدة ${i + 1}: العدد والأبعاد`);
      fnd.footings.push({ id: `fo${i + 1}`, code: `ق${i + 1}`, l: user(r.l), w: user(r.w), h: user(r.h), count: user(r.count) });
    });
    if (!(f.footings ?? []).length) missing.push("أبعاد القواعد وعددها");
  }
  return { model: { ...m, foundations: fnd }, missing };
}

/** تغيير طول جدار: يُحرّك طرفه الثاني على محوره */
export function setWallLength(w: QWall, L: number): QWall {
  const cur = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
  const k = L / cur;
  return { ...w, b: { x: w.a.x + (w.b.x - w.a.x) * k, y: w.a.y + (w.b.y - w.a.y) * k }, geo: user(true as const) };
}

/** جدار يضيفه المستخدم بطوله فقط (يُرسم بجانب المسقط؛ الحساب يعتمد طوله وسماكته) */
export function newWall(m: QModel, L: number, t: number, kind: QWall["kind"]["v"]): QWall {
  const pts: Pt[] = [...(m.footprint?.polygon ?? []), ...m.walls.flatMap((w) => [w.a, w.b])];
  const maxY = pts.length ? Math.max(...pts.map((p) => p.y)) : 0;
  const minX = pts.length ? Math.min(...pts.map((p) => p.x)) : 0;
  const n = m.walls.filter((w) => w.id.startsWith("u")).length;
  const y = maxY + 1.2 + n * 0.8;
  return {
    id: `u${Date.now().toString(36)}${n}`,
    a: { x: minX, y },
    b: { x: minX + L, y },
    t: user(t),
    kind: user(kind),
    material: user("brick"),
    underBeam: user(kind === "external"),
    geo: user(true as const),
  };
}

export const wallLength = (w: QWall) => Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
export const roomArea = (poly: Pt[]) => area(poly);
