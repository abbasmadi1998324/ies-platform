/**
 * اختبارات حصر الحديد من البيانات الإنشائية (ديسمبر 2026). كل رقم متوقع محسوب يدوياً في التعليق بجانبه.
 * وزن المتر = d² ÷ 162. الأطوال بالمتر، الغطاء بالسم، التراكب والتثبيت والخطاف بمضاعفات القطر.
 * التشغيل: npm run test:quantities
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultConfig as cfg } from "@/config/quantities";
import { computeQuantities } from "@/lib/quantities/engine";
import { emptyModel } from "@/lib/quantities/defaults";
import { applyFoundation, setWallLength } from "@/lib/quantities/workbench";
import type { Line, Pt, QModel, QWall, V } from "@/lib/quantities/model";

const u = <T,>(v: T): V<T> => ({ v, src: "user", conf: null });
const P = (x: number, y: number): Pt => ({ x, y });
const lines = (m: QModel) => computeQuantities(m, cfg).sections.flatMap((s) => s.lines);
const find = (ls: Line[], key: string) => {
  const l = ls.find((x) => x.key === key);
  assert.ok(l, `السطر ${key} غير موجود`);
  return l!;
};
const wall = (id: string, a: Pt, b: Pt, t: number): QWall => ({ id, a, b, t: u(t), kind: u("external"), material: u("brick"), underBeam: u(false), geo: u(true) });

function model(): QModel {
  const m = emptyModel("اختبار", cfg);
  m.floor = { height: u(3.2), slab: u(0.15), beamDepth: u(0.5), count: u(1) };
  return m;
}
const general = { cover: 5, lap: 40, anchor: 40, hook: 12, stock: 12 };

test("الأساس الشريطي: طولي بالتراكب وعرضي بالتباعد", () => {
  const m = model();
  m.rebar = { general, strips: { length: 60, width: 0.8, long: { n: 5, d: 16 }, trans: { d: 12, s: 0.2 } } };
  const ls = lines(m);
  // طولي: 60 م ⇐ ⌈60÷12⌉−1 = 4 تراكبات × 40×16 ملم = 0.64 ⇐ 5 × (60 + 2.56) = 312.8 م × 256÷162 = 494.30 كغم
  // عرضي: ⌊60÷0.2⌋+1 = 301 × (0.8 − 0.1 + 2×0.144) = 301 × 0.988 = 297.388 م × 144÷162 = 264.34 كغم
  assert.equal(find(ls, "rebar.strips.d16").qty, 494.3);
  assert.equal(find(ls, "rebar.strips.d12").qty, 264.34);
  assert.equal(find(ls, "rebar.strips").qty, 758.65); // 494.30 + 264.34 = 758.64(5)
  assert.equal(find(ls, "rebar.total").qty, 0.76); // 758.65 كغم ÷ 1000
});

test("العمود: طولي بالتثبيت والتراكب، والأتاري من المقطع", () => {
  const m = model();
  m.rebar = { general, columns: [{ count: 8, b: 25, h: 25, height: 3.2, long: { n: 4, d: 16 }, tie: { d: 8, s: 0.2 } }] };
  const ls = lines(m);
  // طولي: 32 سيخ × (3.2 + 0.64 + 0.64) = 32 × 4.48 = 143.36 م × 256÷162 = 226.54 كغم
  // الأتاري: (⌊3.2÷0.2⌋+1) × 8 = 136 × [2(0.25+0.25−0.2) + 2×0.096] = 136 × 0.792 = 107.712 م × 64÷162 = 42.55 كغم
  assert.equal(find(ls, "rebar.columns.d16").qty, 226.54);
  assert.equal(find(ls, "rebar.columns.d8").qty, 42.55);
});

test("القاعدة المنفصلة: الأسياخ بالتباعد في الاتجاهين", () => {
  const m = model();
  m.rebar = { general, footings: [{ count: 4, l: 1.5, w: 1.5, x: { d: 14, s: 0.15 }, y: { d: 14, s: 0.15 } }] };
  const ls = lines(m);
  // كل اتجاه: ⌊(1.5 − 0.1)÷0.15⌋+1 = 10 أسياخ × 4 قواعد = 40 × (1.5 − 0.1 + 2×0.168) = 40 × 1.736 = 69.44 م
  // الاتجاهان: 138.88 م × 196÷162 = 168.03 كغم
  assert.equal(find(ls, "rebar.footings").qty, 168.03);
});

test("نقص البيانات: لا يُحسب العنصر ويُذكر ما ينقص، ولا قيم مفترضة", () => {
  const m = model();
  m.rebar = { general: { cover: 5, lap: 40 }, strips: { length: 60, width: 0.8 } };
  const r = computeQuantities(m, cfg);
  const ls = r.sections.flatMap((s) => s.lines);
  assert.ok(!ls.some((l) => l.key === "rebar.strips"));
  assert.ok(r.warnings.some((w) => w.includes("طول التثبيت") && w.includes("طول الخطاف") && w.includes("طول السيخ التجاري")));
  m.rebar.general = general;
  const r2 = computeQuantities(m, cfg);
  assert.ok(r2.warnings.some((w) => w.includes("الأسس الشريطية") && w.includes("قطر الحديد الطولي") && w.includes("تباعد الحديد العرضي")));
});

test("التقدير الأولي بالنسب لا يدخل المجموع ولا جدول الكميات", () => {
  const m = model();
  m.foundations.footings = [{ id: "F", l: u(1.5), w: u(1.5), h: u(0.6), count: u(4) }];
  m.columns = [{ id: "C", c: P(0, 0), w: u(0.3), d: u(0.4), geo: u(true) }];
  m.rebar = { general, footings: [{ count: 4, l: 1.5, w: 1.5, x: { d: 14, s: 0.15 }, y: { d: 14, s: 0.15 } }] };
  const r = computeQuantities(m, cfg);
  const ls = r.sections.flatMap((s) => s.lines);
  assert.equal(find(ls, "rebar.footings").qty, 168.03);
  assert.equal(find(ls, "rebar.estimate.columns").estimate, true);
  assert.equal(find(ls, "rebar.total").qty, 0.17); // القواعد فقط: 168.03 كغم
  const boqSteel = r.boq.filter((b) => b.description.includes("حديد"));
  assert.equal(boqSteel.length, 1);
  assert.equal(boqSteel[0].qty, 0.17);
  // مؤشر الحديد لكل م³ لا يُحسب مع وجود عناصر غير مفصّلة
  assert.ok(!r.indicators.some((i) => i.key === "steelPerM3"));
});

test("الأسس الشريطية تمتد تحت محاور الجدران المستخرجة", () => {
  const m = model();
  m.walls = [wall("A", P(0, 0), P(10, 0), 0.24), wall("B", P(10, 0), P(10, 8), 0.24)];
  const { model: mm, missing } = applyFoundation(m, { type: "strip", width: 0.8, thickness: 0.4, depth: 1.2 });
  assert.equal(missing.length, 0);
  assert.equal(mm.foundations.strips.length, 2);
  assert.equal(mm.foundations.depth.v, 1.2);
  const none = applyFoundation(m, { type: "strip" });
  assert.deepEqual(none.missing, ["عرض الأساس الشريطي", "سمك الأساس الشريطي"]);
  assert.equal(none.model.foundations.strips.length, 0);
});

test("تعديل طول الجدار يحرك طرفه على محوره", () => {
  const w = setWallLength(wall("A", P(1, 1), P(4, 5), 0.24), 10); // الطول الأصلي 5
  assert.ok(Math.abs(Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) - 10) < 1e-9);
  assert.ok(Math.abs(w.b.x - 7) < 1e-9 && Math.abs(w.b.y - 9) < 1e-9);
  assert.equal(w.geo.src, "user");
});

test("المونة من أبعاد الطابوقة والمفصل لا من معامل", () => {
  const m = model();
  m.walls = [wall("W", P(0, 0), P(5, 0), 0.24)];
  const ls = lines(m);
  const mortar = find(ls, "walls.brick.mortar");
  assert.equal(mortar.qty, 0.81); // 3.66 × [1 − (0.24×0.115×0.075)÷(0.25×0.125×0.085)] = 3.66 × 0.220706
  assert.ok(mortar.formula.includes("حصة المفاصل"));
  assert.ok(find(ls, "walls.brick.volume").formula.includes("(5×3.05 − 0)×0.24"));
});
