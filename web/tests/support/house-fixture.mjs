/**
 * مسقط اختبار مولَّد بقيم معروفة محسوبة يدوياً (ليس مخطط عميل):
 * بيت 10 × 8 م (الوجه الخارجي)، جدران خارجية 0.24 وداخلية 0.12، بالمليمتر (mpu = 0.001)، y للأسفل.
 *
 *   ┌──────── W1 ────────┬──── W2 ──────┐   y = 0
 *   │                    │   حمام        │
 *   │                    ├── D3 ─────────┤   y = 3 (محور)
 *   │  صالة   (عمود)     D2  غرفة نوم    W1
 *   │  درج               │               │
 *   └──── D1 ────────────┴───────────────┘   y = 8
 *  x = 0                x = 5            x = 10
 *
 * خطوط الجدران تُولَّد كحدود اتحاد أشرطة الجدران بعد قطع الفتحات (كما يرسمها CAD: وجهان + كتفا كل فتحة).
 */
import Coordinate from "jsts/org/locationtech/jts/geom/Coordinate.js";
import GeometryFactory from "jsts/org/locationtech/jts/geom/GeometryFactory.js";
import UnaryUnionOp from "jsts/org/locationtech/jts/operation/union/UnaryUnionOp.js";

const K = 1000; // ملم لكل متر
const P = (x, y) => ({ x: x * K, y: y * K });

/** شريط جدار أفقي/عمودي بحدود المتر، مقطوعاً عند الفتحات [from,to] */
function bands(axis, from, to, t, cuts, vertical) {
  const parts = [];
  let s = from;
  for (const [a, b] of [...cuts].sort((p, q) => p[0] - q[0])) {
    if (a > s) parts.push([s, a]);
    s = b;
  }
  if (s < to) parts.push([s, to]);
  return parts.map(([a, b]) =>
    vertical
      ? [P(axis - t / 2, a), P(axis + t / 2, a), P(axis + t / 2, b), P(axis - t / 2, b)]
      : [P(a, axis - t / 2), P(b, axis - t / 2), P(b, axis + t / 2), P(a, axis + t / 2)],
  );
}

export function houseDrawing() {
  const E = 0.24;
  const I = 0.12;
  const polys = [
    ...bands(0.12, 0, 10, E, [[1.5, 3.0], [7.0, 7.6]], false), // الأعلى: W1، W2
    ...bands(7.88, 0, 10, E, [[2.0, 3.2]], false), // الأسفل: D1
    ...bands(0.12, 0, 8, E, [], true), // الأيسر
    ...bands(9.88, 0, 8, E, [[4.5, 6.5]], true), // الأيمن: W1
    ...bands(5, 0.2, 7.8, I, [[1.0, 2.6], [5.0, 5.9]], true), // داخلي عمودي: فتحة مفتوحة 1.6، D2
    ...bands(3, 5, 9.8, I, [[6.0, 6.8]], false), // داخلي أفقي: D3
  ];
  const gf = new GeometryFactory();
  const geoms = polys.map((p) => gf.createPolygon([...p, p[0]].map((q) => new Coordinate(q.x, q.y))));
  const u = UnaryUnionOp.union(gf.createGeometryCollection(geoms));
  const segs = [];
  const ring = (r) => {
    const c = r.getCoordinates();
    for (let i = 0; i + 1 < c.length; i++) segs.push({ a: { x: c[i].x, y: c[i].y }, b: { x: c[i + 1].x, y: c[i + 1].y }, layer: "WALLS" });
  };
  for (let i = 0; i < u.getNumGeometries(); i++) {
    const g = u.getGeometryN(i);
    ring(g.getExteriorRing());
    for (let k = 0; k < g.getNumInteriorRing(); k++) ring(g.getInteriorRingN(k));
  }
  const line = (a, b, layer = "WINDOWS") => segs.push({ a, b, layer });
  // خطوط زجاج الشبابيك (خطان داخل سماكة الجدار)
  for (const [x0, x1] of [[1.5, 3.0], [7.0, 7.6]]) for (const y of [0.08, 0.16]) line(P(x0, y), P(x1, y));
  for (const x of [9.84, 9.92]) line(P(x, 4.5), P(x, 6.5));
  // عمود حر مهشّر 0.3 × 0.3 مركزه (2.5، 4.0)
  const col = [P(2.35, 3.85), P(2.65, 3.85), P(2.65, 4.15), P(2.35, 4.15)];
  col.forEach((p, i) => segs.push({ a: p, b: col[(i + 1) % 4], fill: true, layer: "COLS-HATCH" }));
  // درج: 6 خطوط بعرض 1.0 م وتباعد 0.28
  for (let k = 0; k < 6; k++) segs.push({ a: P(0.6, 5.5 + 0.28 * k), b: P(1.6, 5.5 + 0.28 * k), layer: "0" });
  // خطوط أبعاد على طبقة الأبعاد (تُستبعد)
  segs.push({ a: P(0, -1), b: P(10, -1), layer: "DIM" });
  // أقواس الأبواب: المفصلة عند طرف الفتحة على الوجه الداخلي
  const arcs = [
    { c: P(2.0, 7.76), r: 1.2 * K, a0: -Math.PI / 2, a1: 0, layer: "DOORS" },
    { c: P(4.94, 5.0), r: 0.9 * K, a0: Math.PI / 2, a1: Math.PI, layer: "DOORS" },
    { c: P(6.0, 3.06), r: 0.8 * K, a0: 0, a1: Math.PI / 2, layer: "DOORS" },
  ];
  const T = (s, x, y, h = 0.2) => ({ s, p: P(x, y), h: h * K, rot: 0, layer: "TEXT" });
  const texts = [
    T("صالة", 2.5, 2.0, 0.3),
    T("حمام", 7.5, 1.5, 0.3),
    T("غرفة نوم", 7.5, 5.5, 0.3),
    T("+0.15", 3.5, 6.5),
    T("D1", 2.6, 7.3),
    T("D2", 4.5, 5.45),
    T("D3", 6.4, 3.5),
    T("W1", 2.25, 0.6),
    T("W2", 7.3, 0.6),
    T("W1", 9.4, 5.5),
    // جدول الفتحات خارج المسقط
    T("D1", 12, 1.0),
    T("1.20×2.40", 13.5, 1.0),
    T("D2", 12, 1.5),
    T("0.90×2.10", 13.5, 1.5),
    T("D3", 12, 2.0),
    T("0.80×2.10", 13.5, 2.0),
    T("W1", 12, 2.5),
    T("150×140", 13.5, 2.5),
    T("W2", 12, 3.0),
    T("0.60×0.60", 13.5, 3.0),
  ];
  const dims = [{ a: P(0, -1), b: P(10, -1), value: 10000 }];
  const drawing = {
    kind: "cad",
    unit: "cad",
    insUnits: 4,
    segs,
    arcs,
    texts,
    dims,
    blocks: [],
    bbox: { x0: -100, y0: -1100, x1: 14000, y1: 8100 },
    warnings: [],
  };
  return { drawing, mpu: 0.001 };
}

/** القيم المتوقعة محسوبة يدوياً من الأبعاد أعلاه */
export const houseExpected = {
  walls: 6,
  external: 4,
  internal: 2,
  /** المحاور: 9.76 × 2 + 7.76 × 3 + 4.88 */
  wallLength: 47.68,
  doors: 3,
  windows: 3,
  openings: 1,
  columns: 1,
  rooms: 3,
  stairs: 1,
  footprintArea: 80,
  footprintPerimeter: 36,
  rooms_m2: { صالة: 4.7 * 7.52, حمام: 4.7 * 2.7, "غرفة نوم": 4.7 * 4.7 },
};

/** أسماء إنكليزية للـ PDF (خط Helvetica القياسي لا يرمّز العربية) */
const PDF_NAMES = { صالة: "LIVING", حمام: "BATH", "غرفة نوم": "BEDROOM" };

/**
 * المسقط نفسه كصفحة PDF متجهية بمقياس 1:100 على A4، مع خطوط أبعاد مكتوبة (10.00، 5.00، 5.00) ليُكتشف المقياس.
 * الأقواس منحنيات بيزييه (كما يصدّرها AutoCAD)، والعمود مستطيل مملوء.
 */
export function housePdfContent() {
  const { drawing } = houseDrawing();
  const k = (72 / 25.4) / 100; // نقطة لكل ملم على الأرض بمقياس 1:100
  const X0 = 60;
  const Y0 = 700;
  const P = (p) => [X0 + p.x * k, Y0 - p.y * k];
  const f = (v) => v.toFixed(3);
  let s = "0.3 w\n";
  const fills = [];
  for (const g of drawing.segs) {
    if (g.layer === "DIM") continue;
    if (g.fill) {
      fills.push(g);
      continue;
    }
    const [x1, y1] = P(g.a);
    const [x2, y2] = P(g.b);
    s += `${f(x1)} ${f(y1)} m ${f(x2)} ${f(y2)} l S\n`;
  }
  if (fills.length) {
    s += fills.map((g, i) => `${f(P(g.a)[0])} ${f(P(g.a)[1])} ${i ? "l" : "m"}`).join(" ") + " h f\n";
  }
  const KAPPA = 0.5523;
  for (const a of drawing.arcs) {
    const pt = (t) => ({ x: a.c.x + a.r * Math.cos(t), y: a.c.y + a.r * Math.sin(t) });
    const p0 = pt(a.a0);
    const p3 = pt(a.a1);
    const p1 = { x: p0.x - KAPPA * a.r * Math.sin(a.a0), y: p0.y + KAPPA * a.r * Math.cos(a.a0) };
    const p2 = { x: p3.x + KAPPA * a.r * Math.sin(a.a1), y: p3.y - KAPPA * a.r * Math.cos(a.a1) };
    s += `${P(p0).map(f).join(" ")} m ${[...P(p1), ...P(p2), ...P(p3)].map(f).join(" ")} c S\n`;
  }
  const text = (str, p, hM) => {
    const fs = (hM * 1000) * k;
    const [x, y] = P(p);
    const w = str.length * fs * 0.556;
    return `BT /F1 ${f(fs)} Tf ${f(x - w / 2)} ${f(y - fs * 0.35)} Td (${str}) Tj ET\n`;
  };
  for (const t of drawing.texts) {
    const str = (PDF_NAMES[t.s] ?? t.s).replace("×", "x");
    s += text(str, t.p, t.h / 1000);
  }
  // أبعاد مكتوبة فوق خطوطها
  const dim = (a, b, label) => {
    const [x1, y1] = P(a);
    const [x2, y2] = P(b);
    s += `${f(x1)} ${f(y1)} m ${f(x2)} ${f(y2)} l S\n`;
    s += text(label, { x: (a.x + b.x) / 2, y: a.y - 150 }, 0.2);
  };
  dim({ x: 0, y: -1000 }, { x: 10000, y: -1000 }, "10.00");
  dim({ x: 0, y: 9000 }, { x: 5000, y: 9000 }, "5.00");
  dim({ x: 5000, y: 9000 }, { x: 10000, y: 9000 }, "5.00");
  s += text("SCALE 1:100", { x: 5000, y: 10000 }, 0.3);
  return s;
}
