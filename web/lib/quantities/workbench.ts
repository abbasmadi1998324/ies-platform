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

/* ───────────── طريقة العناصر: كل عنصر إنشائي يُضاف بحده ───────────── */

export type ElementsInput = {
  foundation?: boolean;
  /** خرسانة النظافة تحت الأساس */
  blinding?: boolean;
  groundBeams?: { on?: boolean; w?: number | null; d?: number | null };
  columns?: { on?: boolean; count?: number | null; w?: number | null; d?: number | null };
  beams?: { on?: boolean; length?: number | null; w?: number | null; d?: number | null };
  slab?: boolean;
  stairs?: { on?: boolean; steps?: number | null };
  lintels?: boolean;
};

/**
 * يحوّل اختيارات المستخدم إلى نموذج «طريقة العناصر» (QModel.simple): لا يُحسب إلا المضاف.
 * الأطوال التي تُقرأ من المخطط تُملأ منه: الجسر الأرضي تحت محاور الجدران، والسقف بمساحة حدود البناء.
 */
export function applyElements(
  m: QModel,
  fType: FoundationInput["type"],
  e: ElementsInput,
  stairDefaults: { riser: number; tread: number; waist: number; width: number },
): { model: QModel; missing: string[] } {
  const missing: string[] = [];
  const include: NonNullable<QModel["simple"]>["include"] = {};
  if (e.foundation) {
    if (fType === "strip") include.strips = true;
    else if (fType === "isolated") include.footings = true;
    else if (fType === "raft") include.raft = true;
    else missing.push("نوع الأساس");
  }
  const strips = [...m.foundations.strips.filter((s) => s.kind !== "groundBeam")];
  if (e.groundBeams?.on) {
    include.groundBeams = true;
    const { w, d } = e.groundBeams;
    if (ok(w) && ok(d)) for (const x of m.walls) strips.push({ id: `gb-${x.id}`, a: x.a, b: x.b, w: user(w), d: user(d), kind: "groundBeam" });
    else missing.push("عرض وعمق الجسر الأرضي");
  }
  let columns: NonNullable<QModel["simple"]>["columns"] = null;
  if (e.columns?.on) {
    include.columns = true;
    const { count, w, d } = e.columns;
    if (ok(count) && ok(w) && ok(d)) columns = { count: Math.round(count), w, d };
    else if (!m.columns.length) missing.push("عدد الأعمدة ومقطعها");
  }
  let beams = m.beams;
  if (e.beams?.on) {
    include.beams = true;
    const { length, w, d } = e.beams;
    if (ok(length) && ok(w) && ok(d)) beams = [{ id: "جسور", clearLength: user(length), w: user(w), d: user(d) }];
    else missing.push("طول الجسور وعرضها وعمقها");
  }
  if (e.slab) {
    include.slab = true;
    if (!m.footprint) missing.push("حدود البناء (لمساحة السقف)");
  }
  let stairs = m.stairs;
  if (e.stairs?.on) {
    include.stairs = true;
    const { steps } = e.stairs;
    if (ok(steps))
      stairs = [
        {
          id: "د1",
          steps: user(Math.round(steps)),
          width: user(stairDefaults.width),
          riser: user(stairDefaults.riser),
          tread: user(stairDefaults.tread),
          waist: user(stairDefaults.waist),
          landingArea: user(0),
        },
      ];
    else if (!m.stairs.length) missing.push("عدد بايات الدرج");
  }
  if (e.lintels) include.lintels = true;
  return { model: { ...m, foundations: { ...m.foundations, strips }, beams, stairs, simple: { include, columns, blinding: !!(e.foundation && e.blinding) } }, missing };
}
