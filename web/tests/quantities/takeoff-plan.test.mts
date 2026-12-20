/**
 * اختبارات تطوير «حصر الكميات من المخطط» (ديسمبر 2026):
 *  - فصل المخططات المتعددة في ملف واحد (findSheets / cropDrawing)
 *  - ربط الجدران بالغرف وعدم تكرار الجدار المشترك (wallRoomLinks)
 *  - أبعاد الغرفة المستطيلة، دمج غرفتين قسّمهما خط أثاث، مطابقة الأبعاد المكتوبة
 * على مسقط مولَّد بقيم محسوبة يدوياً (tests/support/house-fixture.mjs) — لا ملفات عملاء.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultConfig as cfg } from "@/config/quantities";
import { computeQuantities } from "@/lib/quantities/engine";
import { wallRoomLinks } from "@/lib/quantities/engine/adjacency";
import { analyzeRooms } from "@/lib/quantities/engine/rooms";
import { analyzeWalls } from "@/lib/quantities/engine/walls";
import { emptyModel } from "@/lib/quantities/defaults";
import { area, rectDims } from "@/lib/quantities/geom";
import { mergeRoomPolygons } from "@/lib/quantities/merge";
import { extractPlan } from "@/lib/quantities/extract";
import { checkDimensions } from "@/lib/quantities/plan/scale";
import { cropDrawing, findSheets } from "@/lib/quantities/plan/sheets";
import type { Pt, QModel, QWall, V } from "@/lib/quantities/model";
import type { Drawing } from "@/lib/plan/types";
import { houseDrawing as houseRaw } from "../support/house-fixture.mjs";

/** المسقط المولَّد بنوع Drawing (الملف المساعد JavaScript بلا أنواع) */
const houseDrawing = () => houseRaw() as unknown as { drawing: Drawing; mpu: number };

const near = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const u = <T,>(v: T): V<T> => ({ v, src: "user", conf: null });
const P = (x: number, y: number): Pt => ({ x, y });

/* ───────────── فصل المخططات ───────────── */

/** ملف فيه نسختان من المسقط متباعدتان 30 م، كل منهما داخل إطار لوحة مزدوج، مع جدول عنوان بلا أبواب */
function twoSheets(): { d: Drawing; mpu: number } {
  const { drawing, mpu } = houseDrawing();
  const K = 1 / mpu;
  const shift = (d: Drawing, dx: number): Drawing => ({
    ...d,
    segs: d.segs.map((s) => ({ ...s, a: { x: s.a.x + dx, y: s.a.y }, b: { x: s.b.x + dx, y: s.b.y } })),
    arcs: d.arcs.map((a) => ({ ...a, c: { x: a.c.x + dx, y: a.c.y } })),
    texts: d.texts.map((t) => ({ ...t, p: { x: t.p.x + dx, y: t.p.y } })),
    dims: d.dims.map((x) => ({ ...x, a: { x: x.a.x + dx, y: x.a.y }, b: { x: x.b.x + dx, y: x.b.y } })),
    blocks: d.blocks.map((b) => ({ ...b, p: { x: b.p.x + dx, y: b.p.y } })),
  });
  const frame = (x0: number, y0: number, x1: number, y1: number) => [
    { a: P(x0, y0), b: P(x1, y0) },
    { a: P(x1, y0), b: P(x1, y1) },
    { a: P(x1, y1), b: P(x0, y1) },
    { a: P(x0, y1), b: P(x0, y0) },
  ];
  const sheet = (dx: number) => {
    const h = shift(drawing, dx);
    const border = [...frame(dx - 3 * K, -3 * K, dx + 16 * K, 12 * K), ...frame(dx - 3.3 * K, -3.3 * K, dx + 16.3 * K, 12.3 * K)];
    // جدول العنوان: خانات مستطيلة بلا أقواس
    const title = [0, 1, 2, 3, 4, 5].flatMap((i) => frame(dx + 11.5 * K, (i * 1.5 - 2.5) * K, dx + 15.5 * K, (i * 1.5 - 1.2) * K));
    return { ...h, segs: [...h.segs, ...border, ...title] };
  };
  const a = sheet(0);
  const b = sheet(30 * K);
  const segs = [...a.segs, ...b.segs];
  const xs = segs.flatMap((s) => [s.a.x, s.b.x]);
  const ys = segs.flatMap((s) => [s.a.y, s.b.y]);
  return {
    mpu,
    d: {
      ...drawing,
      segs,
      arcs: [...a.arcs, ...b.arcs],
      texts: [...a.texts, ...b.texts],
      dims: [...a.dims, ...b.dims],
      blocks: [...a.blocks, ...b.blocks],
      bbox: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) },
    },
  };
}

test("مخطط واحد في الملف: لا حاجة للاختيار", () => {
  const { drawing } = houseDrawing();
  assert.deepEqual(findSheets(drawing), []);
});

test("لوحة فيها مسقطان داخل إطارين: يُكتشف مخططان بلا إطار ولا جدول عنوان، وكل مخطط يُحصر وحده", () => {
  const { d, mpu } = twoSheets();
  const h = houseDrawing();
  const single = extractPlan(h.drawing, h.mpu, cfg);
  const sheets = findSheets(d);
  assert.equal(sheets.length, 2);
  assert.ok(sheets[0].box.x0 < sheets[1].box.x0, "الترتيب من اليسار لليمين");
  for (const s of sheets) {
    // صندوق المسقط بحدود البيت (10 × 8 م) لا بحدود الإطار (19 × 15 م)
    near((s.box.x1 - s.box.x0) * mpu, 10, 0.5);
    near((s.box.y1 - s.box.y0) * mpu, 8, 0.5);
    // القصّ يعطي ما يعطيه المسقط وحده بالضبط (المقارنة بالمسقط نفسه في البيئة نفسها، لا بأرقام ثابتة)
    const ex = extractPlan(cropDrawing(d, s.box), mpu, cfg);
    assert.equal(ex.stats.walls, single.stats.walls, "عدد الجدران");
    assert.equal(ex.stats.rooms, single.stats.rooms, "عدد الغرف");
    near(ex.stats.wallLength, single.stats.wallLength, 1e-3);
    near(ex.stats.footprintArea ?? 0, single.stats.footprintArea ?? 0, 0.01);
  }
});

/* ───────────── ربط الجدران بالغرف ───────────── */

function wall(id: string, a: Pt, b: Pt, t: number, kind: "external" | "internal"): QWall {
  return { id, a, b, t: u(t), kind: u(kind), material: u("brick"), underBeam: u(false), geo: u(true) };
}

/**
 * غرفتان 4 × 4 م (صافي) بينهما جدار داخلي 0.12، والخارجي 0.24 (محاور):
 *  x: 0 ─ 4.18 ─ 8.36 (محور الخارجي على 0 و8.36، الداخلي على 4.18)، y: 0 ─ 4.24
 */
function twoRooms(): QModel {
  const m = emptyModel("اختبار", cfg);
  m.floor = { height: u(3.2), slab: u(0.15), beamDepth: u(0.5), count: u(1) };
  const H = 4.24;
  m.walls = [
    wall("top", P(0, 0), P(8.36, 0), 0.24, "external"),
    wall("bot", P(0, H), P(8.36, H), 0.24, "external"),
    wall("left", P(0, 0), P(0, H), 0.24, "external"),
    wall("right", P(8.36, 0), P(8.36, H), 0.24, "external"),
    wall("mid", P(4.18, 0), P(4.18, H), 0.12, "internal"),
  ];
  const room = (id: string, x0: number, x1: number) => ({ id, name: id, polygon: [P(x0, 0.12), P(x1, 0.12), P(x1, H - 0.12), P(x0, H - 0.12)], wet: u(null), floor: u("ceramic" as const), openingIds: [], counterLength: null, geo: u(true as const) });
  m.rooms = [room("A", 0.12, 4.12), room("B", 4.24, 8.24)];
  return m;
}

test("ربط الجدار بالغرف: الجدار المشترك يحدّ الغرفتين بطوله الصافي", () => {
  const m = twoRooms();
  const links = wallRoomLinks(m, cfg);
  const mid = links.filter((l) => l.wallId === "mid").sort((a, b) => a.roomId.localeCompare(b.roomId));
  assert.deepEqual(
    mid.map((l) => l.roomId),
    ["A", "B"],
  );
  for (const l of mid) near(l.length, 4, 0.13); // ضلع الغرفة 4 م (+ تجاوز نصف السماكة عند الطرفين على الأكثر)
  // الجدار الأيسر يحدّ A فقط، والأيمن B فقط
  assert.deepEqual(
    links.filter((l) => l.wallId === "left").map((l) => l.roomId),
    ["A"],
  );
  assert.deepEqual(
    links.filter((l) => l.wallId === "right").map((l) => l.roomId),
    ["B"],
  );
});

test("أطوال جدران الغرفة: خارجي وداخلي، والمستطيلة تُعرض بالطول × العرض", () => {
  const m = twoRooms();
  const rooms = analyzeRooms(m, [], cfg);
  const A = rooms.find((r) => r.id === "A")!;
  near(A.area, 16);
  near(A.perimeter, 16);
  assert.deepEqual(A.dims, { l: 4, w: 4 });
  near(A.intLen, 4, 0.13); // الجدار الوسطي
  near(A.extLen, 12, 0.4); // أعلى + أسفل + أيسر
  assert.deepEqual(A.walls.map((w) => w.no).sort(), ["ج1", "ج2", "ج3", "ج5"].sort());
});

test("إجمالي أطوال الجدران يحسب المشترك مرة واحدة", () => {
  const m = twoRooms();
  const r = computeQuantities(m, cfg);
  const lines = r.sections.find((s) => s.key === "walls")!.lines;
  const total = lines.find((l) => l.key === "walls.length.total")!;
  const walls = analyzeWalls(m, cfg).walls;
  near(total.net, walls.reduce((s, w) => s + w.length, 0), 1e-9);
  // مجموع أطوال حدود الغرف أكبر من الإجمالي لأن الجدار المشترك يظهر في الغرفتين — لا يُجمع منه الإجمالي
  const rooms = analyzeRooms(m, [], cfg);
  assert.ok(rooms.reduce((s, x) => s + x.extLen + x.intLen, 0) > total.net - walls.find((w) => w.id === "mid")!.length);
  // ملخص حسب النوع والسماكة: خارجي 0.24 (4 جدران) وداخلي 0.12 (جدار واحد)
  const sum = r.sections.find((s) => s.key === "walls")!.tables.find((t) => t.key === "walls-summary")!;
  assert.deepEqual(
    sum.rows.map((x) => [x.kind, x.count]),
    [
      ["خارجي", 4],
      ["داخلي", 1],
    ],
  );
  // الجدول الموحّد لا يدخل فيه أطوال الجدران (قياسات لا بنود أعمال)
  assert.ok(!r.boq.some((b) => b.description.startsWith("أطوال") || b.description.startsWith("إجمالي أطوال")));
});

test("أبعاد المضلع: المستطيل فقط", () => {
  assert.deepEqual(rectDims([P(0, 0), P(5, 0), P(5, 3), P(0, 3)]), { l: 5, w: 3 });
  assert.equal(rectDims([P(0, 0), P(5, 0), P(5, 3), P(2, 3), P(2, 5), P(0, 5)]), null);
  assert.equal(rectDims([P(0, 0), P(5, 0), P(6, 3), P(0, 3)]), null);
});

/* ───────────── دمج غرفتين قسّمهما خط ───────────── */

test("دمج غرفتين متلاصقتين يفصلهما خط 5 سم: المساحة = المجموع + الخط", () => {
  const a = [P(0, 0), P(2, 0), P(2, 1.5), P(0, 1.5)];
  const b = [P(0, 1.55), P(2, 1.55), P(2, 3), P(0, 3)];
  const m = mergeRoomPolygons(a, b);
  assert.ok(m);
  near(area(m), 6, 1e-3);
  assert.equal(m.length, 4);
});

test("لا دمج لغرفتين بينهما جدار حقيقي (فجوة 40 سم)", () => {
  const a = [P(0, 0), P(2, 0), P(2, 1.5), P(0, 1.5)];
  const b = [P(0, 1.9), P(2, 1.9), P(2, 3), P(0, 3)];
  assert.equal(mergeRoomPolygons(a, b), null);
});

/* ───────────── مطابقة الأبعاد المكتوبة ───────────── */

test("مطابقة الأبعاد: الأبعاد المطابقة تُقبل، والبُعد المزوّر يظهر متعارضاً بفرقه", () => {
  const { drawing, mpu } = houseDrawing();
  const K = 1 / mpu;
  // أبعاد CAD على الوجه الخارجي للبيت (10 × 8 م) ونصفه
  const dims = [
    { a: P(0, 0), b: P(10 * K, 0), value: 10 * K },
    { a: P(0, 0), b: P(0, 8 * K), value: 8 * K },
    { a: P(0, 0), b: P(5 * K, 0), value: 5 * K },
    { a: P(5 * K, 0), b: P(10 * K, 0), value: 5 * K },
  ];
  const ok = checkDimensions({ ...drawing, dims }, mpu, cfg);
  assert.equal(ok.length, 4);
  assert.ok(ok.every((c) => c.ok));
  for (const c of ok) near(c.measured, c.value, 1e-9);
  const bad = checkDimensions({ ...drawing, dims: dims.map((x, i) => (i === 3 ? { ...x, value: 6 * K } : x)) }, mpu, cfg);
  const wrong = bad.filter((c) => !c.ok);
  assert.equal(wrong.length, 1);
  near(wrong[0].value, 6, 1e-9);
  near(wrong[0].measured, 5, 1e-9);
  near(wrong[0].diffPct, (5 / 6 - 1) * 100, 1e-6);
});

/* ───────────── طريقة العناصر (ديسمبر 2026) ───────────── */

test("طريقة العناصر: لا يُحسب إلا العنصر المضاف، والحديد = الحجم × النسبة + الهدر بالطن", () => {
  const m = twoRooms();
  m.foundations.footings = [{ id: "F", l: u(1.5), w: u(1.5), h: u(0.6), count: u(4) }];
  m.simple = { include: { footings: true } };
  assert.ok(!computeQuantities(m, cfg).sections.flatMap((s) => s.lines).some((l) => l.key === "concrete.blinding"), "النظافة لا تُحسب إلا إذا أُضيفت");
  m.simple = { include: { footings: true }, blinding: true };
  const r = computeQuantities(m, cfg);
  const lines = r.sections.flatMap((s) => s.lines);
  const keys = lines.map((l) => l.key);
  assert.ok(keys.includes("concrete.footings"));
  assert.ok(keys.includes("concrete.blinding"), "النظافة المضافة تتبع الأساس");
  assert.ok(!keys.includes("concrete.slab"), "السقف غير مضاف فلا يُحسب رغم وجود البصمة");
  assert.ok(!keys.includes("concrete.lintels"), "الأعتاب غير مضافة");
  const steel = lines.find((l) => l.key === "rebar.footings")!;
  near(steel.net, (5.4 * cfg.rebar.footings.value) / 1000, 0.005); // 5.4 م³ × 80 كغم/م³ = 0.432 طن (يُعرض بمنزلتين)
  assert.equal(steel.unit, "طن");
  const total = lines.find((l) => l.key === "rebar.total")!;
  assert.equal(total.wastePct, cfg.rebar.waste.value);
  near(total.qty, 0.4536, 0.005); // 0.432 × 1.05 = 0.4536
  assert.ok(r.boq.some((b) => b.description === "مجموع حديد التسليح"));
});

test("طريقة العناصر: أعمدة يدوية (العدد × المقطع × الارتفاع الصافي × الطوابق)", () => {
  const m = twoRooms();
  m.floor.count = u(2);
  m.simple = { include: { columns: true }, columns: { count: 10, w: 0.3, d: 0.3 } };
  const r = computeQuantities(m, cfg);
  const c = r.sections.flatMap((s) => s.lines).find((l) => l.key === "concrete.columns")!;
  near(c.net, 10 * 0.09 * 3.05 * 2, 1e-9); // 5.49 م³
});

test("طريقة العناصر: الطابوق = المساحة الصافية × 95 (مثال: جدار 10 × 3 = 30 م² ⇐ 2850 طابوقة)", () => {
  const m = emptyModel("اختبار", cfg);
  m.floor = { height: u(3.15), slab: u(0.15), beamDepth: u(0.5), count: u(1) }; // ارتفاع صافٍ 3 م
  m.walls = [wall("W", P(0, 0), P(10, 0), 0.24, "external")];
  m.simple = { include: {} };
  const r = computeQuantities(m, cfg);
  const b = r.sections.flatMap((s) => s.lines).find((l) => l.key === "walls.brick.count")!;
  assert.equal(b.qty, 2850);
});

test("الأعمال الترابية لا تظهر في أي طريقة", () => {
  const m = twoRooms();
  m.foundations.footings = [{ id: "F", l: u(1.5), w: u(1.5), h: u(0.6), count: u(4) }];
  for (const simple of [undefined, { include: { footings: true } }]) {
    m.simple = simple;
    const r = computeQuantities(m, cfg);
    assert.ok(!r.sections.some((s) => s.key === "earth"));
    assert.ok(!r.boq.some((b) => b.section === "earth"));
  }
});

test("طريقة العناصر: الدرج = عدد البايات × 1.10 × 0.17 × 0.30", () => {
  const m = twoRooms();
  m.stairs = [{ id: "د1", steps: u(20), width: u(1.1), riser: u(0.17), tread: u(0.3), waist: u(0.15), landingArea: u(0) }];
  m.simple = { include: { stairs: true } };
  const c = computeQuantities(m, cfg).sections.flatMap((s) => s.lines).find((l) => l.key === "concrete.stairs")!;
  near(c.net, 1.12, 0.005); // 20 × 1.1 × 0.17 × 0.3 = 1.122
});
