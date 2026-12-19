/**
 * اختبارات وحدة لمحرك «حساب الكميات من المخطط».
 * كل رقم متوقع هنا محسوب يدوياً (الحساب مكتوب في التعليق بجانبه) بإعدادات config/quantities.ts الافتراضية.
 * التشغيل: npm run test:quantities
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { defaultConfig as cfg, resolveConfig } from "@/config/quantities";
import { computeQuantities } from "@/lib/quantities/engine";
import { analyzeWalls } from "@/lib/quantities/engine/walls";
import { analyzeRooms } from "@/lib/quantities/engine/rooms";
import { analyzeFinishes } from "@/lib/quantities/engine/finishes";
import { mortarMaterials, concreteMaterials } from "@/lib/quantities/engine/mix";
import { indicators } from "@/lib/quantities/engine/summary";
import { weakest } from "@/lib/quantities/core";
import { emptyModel, openingDefaults } from "@/lib/quantities/defaults";
import type { Line, Pt, QModel, QOpening, QWall, V } from "@/lib/quantities/model";

const u = <T,>(v: T): V<T> => ({ v, src: "user", conf: null });
const P = (x: number, y: number): Pt => ({ x, y });
const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

function model(): QModel {
  const m = emptyModel("اختبار", cfg);
  m.floor = { height: u(3.2), slab: u(0.15), beamDepth: u(0.5), count: u(1) };
  return m;
}
function wall(id: string, a: Pt, b: Pt, t: number, underBeam = false, kind: "external" | "internal" = "internal"): QWall {
  return { id, a, b, t: u(t), kind: u(kind), material: u("brick"), underBeam: u(underBeam), geo: u(true) };
}
function opening(id: string, wallId: string, type: QOpening["type"], width: number, at = 1): QOpening {
  const d = openingDefaults(type, "normal", cfg);
  return { id, wallId, type, role: "normal", at, width: u(width), height: u(d.height.v), sill: u(d.sill.v), geo: u(true) };
}
const findLine = (r: ReturnType<typeof computeQuantities>, key: string): Line => {
  const l = r.sections.flatMap((s) => s.lines).find((x) => x.key === key);
  assert.ok(l, `السطر ${key} غير موجود`);
  return l;
};

test("جدار بلا فتحات: 5 م × 0.24 م، ارتفاع صافٍ 3.05", () => {
  const m = model();
  m.walls = [wall("W", P(0, 0), P(5, 0), 0.24)];
  const w = analyzeWalls(m, cfg).walls[0];
  near(w.hw, 3.05); // 3.2 − 0.15
  near(w.length, 5);
  near(w.gross, 15.25); // 5 × 3.05
  near(w.net, 15.25);
  near(w.volume, 3.66); // 15.25 × 0.24
  const r = computeQuantities(m, cfg);
  // طابوق/م³ = 1 ÷ (0.25 × 0.125 × 0.085) = 376.4706؛ 3.66 × 376.4706 = 1377.88 × 1.05 = 1446.78 ⇐ 1447
  const bricks = findLine(r, "walls.brick.count");
  assert.equal(bricks.net, 1377.88);
  assert.equal(bricks.qty, 1447);
  // المونة من الأبعاد (ديسمبر 2026): حصة المفاصل = 1 − (0.24×0.115×0.075) ÷ (0.25×0.125×0.085) = 1 − 0.00207 ÷ 0.00265625 = 0.220706
  // 3.66 × 0.220706 = 0.8078 ⇐ 0.81؛ الجاف 0.8078 × 1.33 = 1.07437؛ السمنت 1.07437 ÷ 4 = 0.26859 م³ × 1440 = 386.8 كغم ÷ 50 = 7.74 ⇐ 8 أكياس؛ الرمل 1.07437 × 3 ÷ 4 = 0.8058
  assert.equal(findLine(r, "walls.brick.mortar").qty, 0.81);
  assert.equal(findLine(r, "walls.brick.mortar.cement").qty, 8);
  assert.equal(findLine(r, "walls.brick.mortar.sand").qty, 0.81);
});

test("جدار تحت جسر: الارتفاع الصافي = 3.2 − 0.5", () => {
  const m = model();
  m.walls = [wall("W", P(0, 0), P(5, 0), 0.24, true)];
  const w = analyzeWalls(m, cfg).walls[0];
  near(w.hw, 2.7);
  near(w.gross, 13.5);
});

test("جدار فيه باب وشباك", () => {
  const m = model();
  m.walls = [wall("W", P(0, 0), P(5, 0), 0.24)];
  m.openings = [opening("D", "W", "door", 0.9, 1), opening("Wn", "W", "window", 1.5, 3.5)];
  const { walls, openings } = analyzeWalls(m, cfg);
  near(openings[0].area, 1.89); // 0.9 × 2.1
  near(openings[1].area, 2.1); // 1.5 × 1.4
  const w = walls[0];
  near(w.openings, 3.99);
  near(w.net, 11.26); // 15.25 − 3.99
  // الأعتاب: (0.9 + 0.4) × 0.24 × 0.2 = 0.0624؛ (1.5 + 0.4) × 0.24 × 0.2 = 0.0912
  near(w.lintelsVolume, 0.1536);
  near(w.volume, 2.5488); // 11.26 × 0.24 − 0.1536
  const r = computeQuantities(m, cfg);
  assert.equal(findLine(r, "openings.door.frames").qty, 5.1); // 2 × 2.1 + 0.9
  assert.equal(findLine(r, "openings.window.frames").qty, 5.8); // 2 × (1.4 + 1.5)
  assert.equal(findLine(r, "openings.window.glass").qty, 2.1);
  assert.equal(findLine(r, "openings.lintels").qty, 0.15);
});

test("قاعدة الخصم: الفتحات الأصغر من الحد لا تُخصم", () => {
  const m = model();
  m.walls = [wall("W", P(0, 0), P(5, 0), 0.24)];
  m.openings = [opening("D", "W", "door", 0.9), opening("Wn", "W", "window", 1.5, 3.5)];
  const c = resolveConfig({ openings: { deductMinArea: 2 } });
  const w = analyzeWalls(m, c).walls[0];
  near(w.openings, 2.1); // الباب 1.89 < 2 لا يُخصم
});

test("تقاطع T: لا يُحسب حجم التقاطع مرتين", () => {
  const m = model();
  m.walls = [wall("A", P(0, 0), P(6, 0), 0.24), wall("B", P(3, 0), P(3, 4), 0.12)];
  const [a, b] = analyzeWalls(m, cfg).walls;
  near(a.length, 6); // الأسمك يأخذ التقاطع كاملاً
  // B يمتد 0.12 إلى محور A ثم يُطرح ما يقع داخل A (0.24 × 0.12): (4.12 × 0.12 − 0.0288) ÷ 0.12 = 3.88 = 4 − 0.12
  near(b.length, 3.88);
  near(a.volume + b.volume, (1.44 + 0.4656) * 3.05); // مساحة الاتحاد × الارتفاع
});

test("تقاطع L: الزاوية تُحسب مرة واحدة", () => {
  const m = model();
  m.walls = [wall("A", P(0, 0), P(4, 0), 0.24, false, "external"), wall("B", P(0, 0), P(0, 3), 0.24, false, "external")];
  const [a, b] = analyzeWalls(m, cfg).walls;
  near(a.length, 4.12); // الأطول يأخذ الزاوية الخارجية
  near(b.length, 2.88);
  near((a.length + b.length) * 0.24, 1.68); // المسقط الحقيقي للجدارين: (4 + 0.12) × 0.24 + (3 − 0.12) × 0.24 = 1.68
});

test("جدار بين عمودين: حجم الأعمدة يُطرح من البناء", () => {
  const m = model();
  m.walls = [wall("W", P(0, 0), P(4, 0), 0.24)];
  const col = (c: Pt) => ({ id: "c", c, w: u(0.3), d: u(0.3), geo: u(true as const) });
  m.columns = [col(P(0, 0)), col(P(4, 0))];
  const w = analyzeWalls(m, cfg).walls[0];
  near(w.length, 4);
  // داخل كل عمود: 0.15 × 0.24 = 0.036 ⇐ 0.072 × 3.05 = 0.2196
  near(w.columnsVolume, 0.2196);
  near(w.volume, 2.7084); // 4 × 0.24 × 3.05 − 0.2196
});

test("غرفة 4 × 5: المساحة والمحيط والتشطيبات", () => {
  const m = model();
  m.rooms = [{ id: "r", name: "غرفة", polygon: [P(0, 0), P(4, 0), P(4, 5), P(0, 5)], wet: u(null), floor: u("ceramic"), openingIds: [], counterLength: null, geo: u(true) }];
  const rooms = analyzeRooms(m, []);
  near(rooms[0].area, 20);
  near(rooms[0].perimeter, 18);
  near(rooms[0].wallsNet, 54.9); // 18 × 3.05
  const f = analyzeFinishes(m, cfg, rooms)[0];
  near(f.gypsumWalls, 54.9);
  near(f.ceiling, 20);
  near(f.skirting, 18);
  const r = computeQuantities(m, cfg);
  assert.equal(findLine(r, "finishes.floor.ceramic").qty, 21.4); // 20 × 1.07
  assert.equal(findLine(r, "finishes.floor.ceramic.count").qty, 60); // 20 ÷ 0.36 = 55.56 × 1.07 = 59.44 ⇐ 60
  assert.equal(findLine(r, "finishes.paint.liters").qty, 14.98); // 74.9 × 2 ÷ 10
});

test("حمام 4 × 5: الكاشي والعزل", () => {
  const m = model();
  m.rooms = [{ id: "r", name: "حمام", polygon: [P(0, 0), P(4, 0), P(4, 5), P(0, 5)], wet: u("bath"), floor: u("ceramic"), openingIds: [], counterLength: null, geo: u(true) }];
  const rooms = analyzeRooms(m, []);
  const f = analyzeFinishes(m, cfg, rooms)[0];
  near(f.bathTiles, 43.2); // 18 × 2.4
  near(f.gypsumWalls, 11.7); // 54.9 − 43.2
  assert.equal(f.skirting, 0);
  const r = computeQuantities(m, cfg);
  assert.equal(findLine(r, "insulation.wet").qty, 25.4); // 20 + 18 × 0.3
});

test("قاعدة منفصلة: الخرسانة والنظافة والحفر والردم والحديد", () => {
  const m = model();
  m.foundations.depth = u(1.5);
  m.foundations.footings = [{ id: "F", l: u(1.5), w: u(1.5), h: u(0.6), count: u(4) }];
  const r = computeQuantities(m, cfg);
  assert.equal(findLine(r, "concrete.footings").qty, 5.4); // 1.5 × 1.5 × 0.6 × 4
  assert.equal(findLine(r, "concrete.blinding").qty, 1.16); // 1.7 × 1.7 × 0.1 × 4 = 1.156
  assert.equal(findLine(r, "earth.excavation").qty, 26.46); // 2.1 × 2.1 × 1.5 × 4
  assert.equal(findLine(r, "earth.backfill").qty, 19.9); // 26.46 − 5.4 − 1.156 = 19.904
  assert.equal(findLine(r, "earth.haul").qty, 8.2); // 6.556 × 1.25 = 8.195
  // بلا تفاصيل تسليح: تقدير أولي بالنسبة للاسترشاد فقط، لا يدخل المجموع ولا جدول الكميات
  const rebar = findLine(r, "rebar.estimate.footings");
  assert.equal(rebar.qty, 432); // 5.4 × 80
  assert.equal(rebar.estimate, true);
  assert.ok(!r.sections.flatMap((s) => s.lines).some((l) => l.key === "rebar.total"));
  assert.ok(!r.boq.some((b) => b.description.includes("حديد")));
  // الخلطة 1:2:4: الجاف 5.4 × 1.54 = 8.316؛ السمنت 8.316 ÷ 7 = 1.188 م³ × 1440 ÷ 50 = 34.21 ⇐ 35 كيس
  assert.equal(findLine(r, "concrete.structural.cement").qty, 35);
  assert.equal(findLine(r, "concrete.structural.sand").qty, 2.38); // 8.316 × 2 ÷ 7 = 2.376
  assert.equal(findLine(r, "concrete.structural.gravel").qty, 4.75); // 8.316 × 4 ÷ 7 = 4.752
});

test("جدول التسليح يتقدم على النسبة: 10 قضبان Ø16 بطول 6 م", () => {
  const m = model();
  m.foundations.footings = [{ id: "F", l: u(1.5), w: u(1.5), h: u(0.6), count: u(4) }];
  m.rebarSchedules = { footings: [{ dia: 16, count: 10, length: 6 }] };
  const l = findLine(computeQuantities(m, cfg), "rebar.footings");
  assert.equal(l.qty, 94.81); // 10 × 6 × 256 ÷ 162 = 94.815
  assert.equal(l.src, "plan-table");
  assert.ok(!l.estimate);
});

test("عمود 0.3 × 0.4", () => {
  const m = model();
  m.columns = [{ id: "C", c: P(0, 0), w: u(0.3), d: u(0.4), geo: u(true) }];
  const r = computeQuantities(m, cfg);
  assert.equal(findLine(r, "concrete.columns").qty, 0.37); // 0.12 × 3.05 = 0.366
  assert.equal(findLine(r, "rebar.estimate.columns").qty, 58.56); // 0.366 × 160 (تقدير أولي فقط)
  m.floor.count = u(2);
  assert.equal(findLine(computeQuantities(m, cfg), "concrete.columns").qty, 0.73); // × 2
});

test("سقف فيه فتحة درج", () => {
  const m = model();
  m.footprint = { polygon: [P(0, 0), P(10, 0), P(10, 8), P(0, 8)], geo: u(true) };
  m.slabVoids = [{ name: "فتحة الدرج", polygon: [P(1, 1), P(3.5, 1), P(3.5, 2.2), P(1, 2.2)] }];
  const r = computeQuantities(m, cfg);
  assert.equal(findLine(r, "concrete.slab").qty, 11.55); // (80 − 3) × 0.15
  assert.equal(r.builtArea.total, 80);
  assert.equal(findLine(r, "insulation.roof").qty, 101.6); // 80 + 36 × 0.6
});

test("الخلطات: المونة 1:3 والخرسانة 1:2:4", () => {
  const mm = mortarMaterials(1, 3, 1.33, cfg);
  near(mm.cementM3, 0.3325);
  near(mm.bags, 9.576); // 0.3325 × 1440 ÷ 50
  near(mm.sand, 0.9975);
  const cm = concreteMaterials(1, 2, 4, cfg);
  near(cm.cementM3, 0.22);
  near(cm.sand, 0.44);
  near(cm.gravel, 0.88);
});

test("المؤشرات خارج المدى تُنبّه", () => {
  const ind = indicators(cfg, 100, 30000, 30, 3000);
  const b = ind.find((i) => i.key === "bricksPerM2")!;
  assert.equal(b.value, 300);
  assert.equal(b.ok, false);
  assert.equal(ind.find((i) => i.key === "steelPerM3")!.value, 100);
});

test("المصدر: النتيجة ترث الأضعف وأدنى ثقة", () => {
  const s = weakest({ v: 1, src: "user" }, { v: 1, src: "plan", conf: 0.8 }, { v: 1, src: "plan-table" }, { v: 1, src: "plan", conf: 0.6 });
  assert.deepEqual(s, { src: "plan", conf: 0.6 });
  const m = model();
  m.walls = [wall("W", P(0, 0), P(5, 0), 0.24)];
  m.walls[0].underBeam = { v: false, src: "default" };
  assert.equal(findLine(computeQuantities(m, cfg), "walls.brick.volume").src, "default");
});

test("الإعدادات: القيمة خارج الحدود تُرفض", () => {
  const c = resolveConfig({ brick: { waste: 99, joint: 0.012 } });
  assert.equal(c.brick.waste.value, 5);
  assert.equal(c.brick.joint.value, 0.012);
});

test("لا أرقام هندسية مكتوبة داخل المحرك (كلها في config/quantities.ts)", () => {
  const dir = join(process.cwd(), "lib", "quantities", "engine");
  const bad: string[] = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".ts"))) {
    const code = readFileSync(join(dir, f), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    code.split("\n").forEach((ln, i) => {
      for (const m of ln.matchAll(/(?<![\w.$])(\d+\.\d+|\.\d+|\d+)(?![\w.])/g)) {
        if (!["0", "1", "2"].includes(m[1])) bad.push(`${f}:${i + 1}: ${m[1]}`);
      }
    });
  }
  assert.deepEqual(bad, []);
});
