import { area, centroid } from "@/lib/quantities/geom";
import type { Pt, QModel, QOpening } from "@/lib/quantities/model";

/**
 * تحويل نموذج المخطط المستخرج (lib/quantities/extract) إلى عناصر ثلاثية الأبعاد بسيطة — دالة صافية بلا مكتبة رسم،
 * تُختبر وحدها، وتحوّلها الواجهة (components/plan3d/Plan3DViewer) إلى مجسمات Three.js.
 *
 * الإحداثيات بالمتر: x و y من المسقط (y للأسفل كما في الرسم)، و z للأعلى.
 * الجدار يُقسم حول فتحاته: أجزاء كاملة الارتفاع بين الفتحات، وجزء تحت جلسة الشباك، وجزء فوق كل فتحة (العتب حتى السقف).
 * طرف الجدار الملاصق لجدار آخر يُمد بنصف سماكة ذلك الجدار حتى تنغلق الزوايا بلا فراغ.
 */

export type Box3 = { a: Pt; b: Pt; t: number; z0: number; z1: number; kind: "external" | "internal" };
export type Glass = { a: Pt; b: Pt; t: number; z0: number; z1: number };
/** فتحة باب أو شباك بمحور الجدار: من a إلى b، بسماكة الجدار t، بين ارتفاعين (للإطار وضلفة الباب وعتبة الشباك) */
export type Frame = {
  type: "door" | "window";
  a: Pt;
  b: Pt;
  t: number;
  z0: number;
  z1: number;
  external: boolean;
  /** الباب الرئيسي للمبنى (للمدخل والدرجات والممر في الموقع) */
  main?: boolean;
  /** اتجاه الخارج (متجه وحدة عمودي على الجدار) للأبواب الخارجية */
  out?: Pt;
};
/** درج: مستطيل المسقط (4 زوايا)، وعدد الدرجات وارتفاع القائمة، واتجاه الصعود على المحور الطويل */
export type Stair3 = { polygon: Pt[]; steps: number; riser: number; reverse: boolean };
export type Floor3 = { id: string; polygon: Pt[]; name: string; area: number; use: RoomUse; label: Pt };
export type RoomUse = "living" | "bedroom" | "bath" | "kitchen" | "outdoor" | "other";
export type Scene3D = {
  walls: Box3[];
  glass: Glass[];
  frames: Frame[];
  floors: Floor3[];
  stairs: Stair3[];
  footprint: Pt[] | null;
  height: number;
  slab: number;
  bounds: { x0: number; y0: number; x1: number; y1: number };
  stats: { walls: number; openings: number; rooms: number; builtArea: number };
};

export type BuildOptions = {
  /** ارتفاع الجدران الصافي (من الأرضية إلى أسفل السقف) */
  height: number;
  /** سمك السقف (يُرسم فوق الجدران عند إظهاره) */
  slab: number;
  /** مستطيلات الدرج المكتشفة في المسقط (من الاستخراج stairsGeo) */
  stairsGeo?: { id: string; polygon: Pt[] }[];
};

function inPoly(p: Pt, poly: Pt[]) {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) r = !r;
  }
  return r;
}

const len = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

function distToSeg(p: Pt, a: Pt, b: Pt) {
  const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  if (!L2) return len(p, a);
  const k = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2));
  return len(p, { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
}

export function roomUse(name: string, wet: "bath" | "kitchen" | null): RoomUse {
  if (wet === "bath" || /حمام|صحي|مرافق|تواليت|wc|bath/i.test(name)) return "bath";
  if (wet === "kitchen" || /مطبخ|kitchen/i.test(name)) return "kitchen";
  if (/غسال|laundry/i.test(name)) return "bath";
  if (/نوم|bed/i.test(name)) return "bedroom";
  if (/حديقة|كراج|مكشوف|حوش|فناء|garden|garage|yard/i.test(name)) return "outdoor";
  if (/صالة|هول|استقبال|معيشة|ضيوف|موزع|living|hall|reception/i.test(name)) return "living";
  // «غرفة» وحدها في المخططات العراقية غرفة نوم غالباً
  if (/^غرف[ةه]?(\s*\d+)?$/.test(name.trim())) return "bedroom";
  return "other";
}

export function buildScene(m: QModel, opt: BuildOptions): Scene3D {
  const H = Math.max(2, opt.height);
  const walls: Box3[] = [];
  const glass: Glass[] = [];
  const frames: Frame[] = [];
  const byWall = new Map<string, QOpening[]>();
  for (const o of m.openings) byWall.set(o.wallId, [...(byWall.get(o.wallId) ?? []), o]);

  for (const w of m.walls) {
    const L = len(w.a, w.b);
    if (L < 0.05) continue;
    const t = Math.max(0.05, w.t.v);
    const ux = (w.b.x - w.a.x) / L;
    const uy = (w.b.y - w.a.y) / L;
    // تمديد الطرف الملاصق لجدار آخر بنصف سماكته (لإغلاق الزاوية)
    const ext = (p: Pt) => {
      let e = 0;
      for (const q of m.walls) {
        if (q === w) continue;
        if (distToSeg(p, q.a, q.b) <= q.t.v / 2 + 0.02) e = Math.max(e, q.t.v / 2);
      }
      return e;
    };
    const e0 = ext(w.a);
    const e1 = ext(w.b);
    const P = (s: number): Pt => ({ x: w.a.x + ux * s, y: w.a.y + uy * s });
    const kind = w.kind.v;
    const ops = (byWall.get(w.id) ?? [])
      .map((o) => ({ o, s0: Math.max(0, o.at - o.width.v / 2), s1: Math.min(L, o.at + o.width.v / 2) }))
      .filter((x) => x.s1 - x.s0 > 0.05)
      .sort((x, y) => x.s0 - y.s0);
    let cur = -e0;
    for (const { o, s0, s1 } of ops) {
      if (s0 > cur + 0.01) walls.push({ a: P(cur), b: P(s0), t, z0: 0, z1: H, kind });
      const sill = o.type === "window" ? Math.max(0, Math.min(H - 0.3, o.sill.v)) : 0;
      const top = Math.max(sill + 0.3, Math.min(H, sill + o.height.v));
      if (sill > 0.01) walls.push({ a: P(s0), b: P(s1), t, z0: 0, z1: sill, kind });
      if (top < H - 0.01) walls.push({ a: P(s0), b: P(s1), t, z0: top, z1: H, kind });
      if (o.type === "window") glass.push({ a: P(s0), b: P(s1), t: Math.min(0.03, t / 4), z0: sill, z1: top });
      if (o.type !== "opening") {
        const fr: Frame = { type: o.type, a: P(s0), b: P(s1), t, z0: sill, z1: top, external: kind === "external", main: o.role === "main" };
        if (o.type === "door" && kind === "external") {
          // اتجاه الخارج: الوجه الذي لا يقع داخل البصمة
          const mid = P((s0 + s1) / 2);
          const n = { x: -uy, y: ux };
          const probe = { x: mid.x + n.x * (t / 2 + 0.3), y: mid.y + n.y * (t / 2 + 0.3) };
          const fp = m.footprint?.polygon;
          const insideN = fp && fp.length >= 3 ? inPoly(probe, fp) : false;
          fr.out = insideN ? { x: -n.x, y: -n.y } : n;
        }
        frames.push(fr);
      }
      cur = Math.max(cur, s1);
    }
    if (L + e1 > cur + 0.01) walls.push({ a: P(cur), b: P(L + e1), t, z0: 0, z1: H, kind });
  }

  const floors: Floor3[] = m.rooms
    .filter((r) => r.polygon.length >= 3)
    .map((r) => ({ id: r.id, polygon: r.polygon, name: r.name, area: area(r.polygon), use: roomUse(r.name, r.wet.v), label: centroid(r.polygon) }));

  // الدرج: نتجاهل ما يقع داخل غرفة نوم أو حمام أو مطبخ (غالباً خطوط خزانة أو بلاط اكتُشفت درجاً خطأً)
  const stairs: Stair3[] = [];
  (opt.stairsGeo ?? []).forEach((g, i) => {
    if (g.polygon.length !== 4) return;
    const c = centroid(g.polygon);
    const host = floors.find((f) => inPoly(c, f.polygon));
    if (host && (host.use === "bedroom" || host.use === "bath" || host.use === "kitchen")) return;
    const st = m.stairs[i];
    const [a, b, d] = [g.polygon[0], g.polygon[1], g.polygon[3]];
    const long = Math.max(len(a, b), len(a, d));
    const steps = Math.max(3, Math.min(20, st?.steps.v ?? Math.round(long / 0.29)));
    const riser = Math.min(0.2, Math.max(0.15, st?.riser.v ?? 0.17));
    stairs.push({ polygon: g.polygon, steps, riser, reverse: stairs.length % 2 === 1 });
  });

  const pts = [...(m.footprint?.polygon ?? []), ...m.walls.flatMap((w) => [w.a, w.b])];
  const bounds = pts.length
    ? { x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) }
    : { x0: 0, y0: 0, x1: 10, y1: 10 };

  return {
    walls,
    glass,
    frames,
    floors,
    stairs,
    footprint: m.footprint?.polygon ?? null,
    height: H,
    slab: Math.max(0.05, opt.slab),
    bounds,
    stats: { walls: m.walls.length, openings: m.openings.length, rooms: floors.length, builtArea: m.footprint ? area(m.footprint.polygon) : floors.reduce((s, f) => s + f.area, 0) },
  };
}
