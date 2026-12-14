/**
 * اختبارات الاستخراج التلقائي (المرحلة 2) على مسقط مولَّد بقيم محسوبة يدوياً (tests/support/house-fixture.mjs).
 * لا ملفات عملاء: test-plans/ خارج git ويُقاس عليه بسكربت المقارنة.
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import test from "node:test";
import { CONFIG_VERSION, resolveConfig } from "../../config/quantities";
import { computeQuantities } from "../../lib/quantities/engine";
import { codeTexts, parseCode, parseOrderedPair, readLevels, tableMeters } from "../../lib/quantities/extract/annotations";
import { extractPlan } from "../../lib/quantities/extract";
import { makeCtx } from "../../lib/quantities/extract/lines";
import { thicknessPeaks } from "../../lib/quantities/extract/walls";
import { area } from "../../lib/plan/geom";
import type { Drawing, Pt } from "../../lib/plan/types";
import { readPdf } from "../../lib/plan/readers/pdf";
import { detectScale } from "../../lib/quantities/plan/scale";
import { houseDrawing, houseExpected, housePdfContent } from "../support/house-fixture.mjs";
import { buildPdf } from "../support/plan-fixtures.mjs";
import { scanLiterals } from "../support/literal-scan.mjs";

const cfg = resolveConfig();
const near = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

function transform(d: Drawing, f: (p: Pt) => Pt, rot = 0, k = 1): Drawing {
  const segs = d.segs.map((s) => ({ ...s, a: f(s.a), b: f(s.b) }));
  const pts = segs.flatMap((s) => [s.a, s.b]);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    ...d,
    segs,
    arcs: d.arcs.map((a) => ({ ...a, c: f(a.c), r: a.r * k, a0: a.a0 + rot, a1: a.a1 + rot })),
    texts: d.texts.map((t) => ({ ...t, p: f(t.p), h: t.h * k, rot: t.rot + rot })),
    dims: d.dims.map((x) => ({ ...x, a: f(x.a), b: f(x.b) })),
    bbox: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) },
  };
}

function checkHouse(d: Drawing, mpu: number) {
  const r = extractPlan(d, mpu, cfg, "اختبار");
  const s = r.stats;
  for (const k of ["walls", "external", "internal", "doors", "windows", "openings", "columns", "rooms", "stairs"] as const) assert.equal(s[k], houseExpected[k], k);
  near(s.wallLength, houseExpected.wallLength, 0.01);
  near(s.footprintArea!, houseExpected.footprintArea, 0.01);
  near(s.footprintPerimeter!, houseExpected.footprintPerimeter, 0.01);
  for (const [name, a] of Object.entries(houseExpected.rooms_m2)) {
    const room = r.model.rooms.find((x) => x.name === name);
    assert.ok(room, name);
    near(area(room.polygon), a, 0.01);
  }
  return r;
}

test("الاستخراج: مسقط الاختبار — العدد والأطوال والمساحات تطابق الحساب اليدوي", () => {
  const { drawing, mpu } = houseDrawing();
  const r = checkHouse(drawing as Drawing, mpu);
  assert.deepEqual(r.thicknesses, [0.12, 0.24]);
  assert.deepEqual(r.levels, [0.15]);
  // الجدران: الخارجية 0.24 والداخلية 0.12، بمصدر «مستخرجة من المخطط» وثقة سماكة قياسية
  for (const w of r.model.walls) {
    assert.equal(w.t.v, w.kind.v === "external" ? 0.24 : 0.12);
    assert.equal(w.t.src, "plan");
    assert.equal(w.t.conf, cfg.extract.confWallStd.value);
    assert.equal(w.underBeam.src, "default");
    assert.equal(w.underBeam.v, w.kind.v === "external");
  }
});

test("الاستخراج: الفتحات — النوع والرمز والأبعاد من جدول الفتحات والأدوار", () => {
  const { drawing, mpu } = houseDrawing();
  const r = extractPlan(drawing as Drawing, mpu, cfg);
  const byCode = (c: string) => r.model.openings.filter((o) => o.code === c);
  const [d1] = byCode("D1");
  assert.equal(d1.type, "door");
  assert.equal(d1.role, "main");
  assert.deepEqual([d1.width.v, d1.width.src, d1.height.v, d1.height.src], [1.2, "plan-table", 2.4, "plan-table"]);
  assert.equal(d1.geo.conf, cfg.extract.confDoorArc.value);
  const [w2] = byCode("W2");
  assert.equal(w2.type, "window");
  assert.equal(w2.role, "bath", "شباك الحمام");
  assert.equal(byCode("W1").length, 2);
  // الفتحة بلا رمز: مستخرجة بثقة منخفضة وارتفاع افتراضي
  const open = r.model.openings.find((o) => o.type === "opening")!;
  assert.equal(open.width.v, 1.6);
  assert.equal(open.width.src, "plan");
  assert.ok(open.width.conf! < cfg.general.lowConfidence.value);
  assert.equal(open.height.src, "default");
  // موقع الشباك W1 الأعلى: مركزه 2.25 من الوجه الخارجي ⇐ 2.13 من بداية المحور (0.12)
  const top = r.model.walls.find((w) => w.id === r.model.openings.find((o) => o.code === "W2")!.wallId)!;
  near(r.model.openings.find((o) => o.code === "W1" && o.wallId === top.id)!.at, 2.13);
  // الشباك W1 الأيمن عرضه المقاس 2.0 والجدول 1.5 ⇐ تنبيه
  assert.ok(r.warnings.some((w) => w.includes("W1") && w.includes("2")));
  assert.deepEqual(
    r.schedule.map((x) => [x.code, x.width, x.height, x.used]),
    [
      ["D1", 1.2, 2.4, 1],
      ["D2", 0.9, 2.1, 1],
      ["D3", 0.8, 2.1, 1],
      ["W1", 1.5, 1.4, 2],
      ["W2", 0.6, 0.6, 1],
    ],
  );
});

test("الاستخراج: الغرف — الأسماء والرطوبة والفتحات المحيطة", () => {
  const { drawing, mpu } = houseDrawing();
  const r = extractPlan(drawing as Drawing, mpu, cfg);
  const room = (n: string) => r.model.rooms.find((x) => x.name === n)!;
  assert.equal(room("حمام").wet.v, "bath");
  assert.equal(room("صالة").wet.v, null);
  assert.equal(room("حمام").geo.conf, cfg.extract.confRoomNamed.value);
  const code = (id: string) => r.model.openings.find((o) => o.id === id)!.code ?? "—";
  assert.deepEqual(room("حمام").openingIds.map(code).sort(), ["D3", "W2", "—"]);
  assert.deepEqual(room("صالة").openingIds.map(code).sort(), ["D1", "D2", "W1", "—"]);
  // الدرج
  assert.deepEqual([r.model.stairs[0].steps.v, r.model.stairs[0].width.v, r.model.stairs[0].tread.v], [6, 1, 0.28]);
  // العمود الحر 0.3 × 0.3
  assert.deepEqual([r.model.columns[0].w.v, r.model.columns[0].d.v], [0.3, 0.3]);
});

test("الاستخراج: النتيجة نفسها بعد تدوير المسقط 30° وتغيير وحدة الرسم (نقاط PDF بمقياس 1:100)", () => {
  const { drawing, mpu } = houseDrawing();
  const th = Math.PI / 6;
  const rot = transform(drawing as Drawing, (p) => ({ x: p.x * Math.cos(th) - p.y * Math.sin(th), y: p.x * Math.sin(th) + p.y * Math.cos(th) }), th);
  checkHouse(rot, mpu);
  // 1 ملم على الأرض = 1/100 ملم على الورق = 72 / 25.4 / 100 نقطة
  const k = 72 / 25.4 / 100;
  const pdf = transform(drawing as Drawing, (p) => ({ x: p.x * k, y: p.y * k }), 0, k);
  checkHouse(pdf, mpu / k);
});

test("الاستخراج من PDF فعلي: القارئ ⇐ المقياس من الأبعاد المكتوبة ⇐ العناصر نفسها", async () => {
  const { drawing } = await readPdf(buildPdf([{ content: housePdfContent() }]), { minVectorSegs: cfg.plan.scannedMinSegs.value });
  const det = detectScale(drawing, cfg);
  assert.equal(det.chosen?.method, "dimensions");
  const r = extractPlan(drawing, det.chosen!.metersPerUnit, cfg);
  for (const k of ["walls", "external", "internal", "doors", "windows", "openings", "columns", "rooms", "stairs"] as const) assert.equal(r.stats[k], houseExpected[k], k);
  near(r.stats.wallLength, houseExpected.wallLength, 0.02);
  near(r.stats.footprintArea!, houseExpected.footprintArea, 0.05);
  const living = r.model.rooms.find((x) => x.name === "LIVING")!;
  near(area(living.polygon), houseExpected.rooms_m2["صالة"], 0.02);
  assert.equal(r.model.rooms.find((x) => x.name === "BATH")!.wet.v, "bath");
  assert.equal(r.schedule.length, 5);
});

test("الاستخراج: النموذج المستخرج يمر في محرك الكميات", () => {
  const { drawing, mpu } = houseDrawing();
  const r = extractPlan(drawing as Drawing, mpu, cfg);
  const q = computeQuantities(r.model, cfg, CONFIG_VERSION);
  assert.ok(q.sections.length > 0);
  assert.ok(q.boq.length > 0);
});

test("الاستخراج: صورة أو مقياس مجهول ⇐ تنبيه بلا عناصر وبلا خطأ", () => {
  const { drawing } = houseDrawing();
  const img = { ...(drawing as Drawing), kind: "image" as const, segs: [], arcs: [], texts: [] };
  const a = extractPlan(img, 0.01, cfg);
  assert.equal(a.stats.walls, 0);
  assert.ok(a.warnings.length > 0);
  const b = extractPlan(drawing as Drawing, 0, cfg);
  assert.equal(b.stats.walls, 0);
  assert.ok(b.warnings[0].includes("المقياس"));
});

test("الاستخراج: شبكة تبليط ليست درجاً", () => {
  const segs = [];
  const K = 1000;
  for (let i = 0; i <= 8; i++) segs.push({ a: { x: 0, y: i * 0.3 * K }, b: { x: 2.4 * K, y: i * 0.3 * K } });
  for (let i = 0; i <= 8; i++) segs.push({ a: { x: i * 0.3 * K, y: 0 }, b: { x: i * 0.3 * K, y: 2.4 * K } });
  const d: Drawing = { kind: "cad", unit: "cad", segs, arcs: [], texts: [], dims: [], blocks: [], bbox: { x0: 0, y0: 0, x1: 2400, y1: 2400 }, warnings: [] };
  assert.equal(extractPlan(d, 0.001, cfg).stats.stairs, 0);
});

test("قمم السماكات: قمة معزولة في خانة واحدة تُقبل، والقمم المتقاربة تُفصل", () => {
  const x = makeCtx(houseDrawing().drawing as Drawing, 0.001, cfg);
  assert.deepEqual(thicknessPeaks([{ t: 240, w: 10 }], x), [240]);
  const p = thicknessPeaks(
    [
      { t: 100, w: 5 },
      { t: 120, w: 5 },
      { t: 240, w: 9 },
    ],
    x,
  );
  assert.deepEqual(p, [100, 120, 240]);
});

test("قراءة النصوص: الرموز والجداول والمناسيب", () => {
  assert.deepEqual(parseCode("D1"), { code: "D1", kind: "door" });
  assert.deepEqual(parseCode("w-12"), { code: "W12", kind: "window" });
  assert.deepEqual(parseCode("ش٣"), { code: "ش3", kind: "window" });
  assert.deepEqual(parseCode("ب 2"), { code: "ب2", kind: "door" });
  assert.equal(parseCode("D1 باب"), null);
  assert.deepEqual(parseOrderedPair("150×140"), [150, 140]);
  const x = makeCtx(houseDrawing().drawing as Drawing, 0.001, cfg);
  assert.equal(tableMeters(150, x), 1.5);
  assert.equal(tableMeters(900, x), 0.9);
  assert.equal(tableMeters(2.1, x), 2.1);
  const t = (s: string) => ({ s, p: { x: 0, y: 0 }, h: 1, rot: 0 });
  assert.deepEqual(
    readLevels([t("+3.20"), t("±0.00"), t("-0.45"), t("0.15+"), t("3.20"), t("+99.00")], x).map((l) => l.value),
    [3.2, 0, -0.45, 0.15],
  );
  assert.equal(codeTexts([t("D1"), t("صالة"), t("W2")]).length, 2);
});

test("لا أرقام هندسية مكتوبة داخل وحدات الاستخراج (كلها في config/quantities.ts)", () => {
  assert.deepEqual(scanLiterals(join(process.cwd(), "lib", "quantities", "extract"), { strip: true }), []);
});
