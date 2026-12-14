/**
 * المرحلة 1: قراءة المخطط واكتشاف المقياس.
 * الملفات تُولَّد داخل الاختبار (PDF متجهي متعدد الصفحات، صفحة ممسوحة، DXF) بقيم معروفة،
 * فلا تُحفظ ملفات عملاء في المستودع. المخططات الحقيقية تُقاس بسكربت test-plans.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { defaultConfig as cfg } from "@/config/quantities";
import { readPdf } from "@/lib/plan/readers/pdf";
import { readCad } from "@/lib/plan/readers/cad";
import type { Drawing } from "@/lib/plan/types";
import { detectScale, guessDimUnit, manualScale, measure } from "@/lib/quantities/plan/scale";
import { toView } from "@/lib/quantities/plan/view";
import { encodePng } from "@/lib/quantities/plan/png";
import { buildDxf, buildPdf, MM, planPage } from "../support/plan-fixtures.mjs";

const near = (a: number, b: number, relPct: number) => assert.ok(Math.abs(a / b - 1) * 100 <= relPct, `${a} ≉ ${b} (±${relPct}%)`);

test("PDF متجهي متعدد الصفحات: المقياس من الأبعاد يطابق المقياس المكتوب", async () => {
  const p1 = planPage(100, 100);
  const pdf = buildPdf([p1, { content: "", image: true }, planPage(100, 50)]);
  const { drawing } = await readPdf(pdf, { page: 1, minVectorSegs: cfg.plan.scannedMinSegs.value });
  assert.equal(drawing.pages, 3);
  assert.equal(drawing.kind, "pdf-vector");
  const s = detectScale(drawing, cfg);
  assert.equal(s.scanned, false);
  assert.equal(s.chosen?.method, "dimensions");
  assert.equal(s.chosen?.dimUnit, "m");
  assert.equal(s.chosen?.checks.matched, 3);
  // 1 م = 10 ملم على الورق = 28.346 نقطة
  near(1 / s.chosen!.metersPerUnit, (1000 / 100) * MM, 0.5);
  assert.equal(s.agree, true);
  // قياس ضلع المسقط 10 م بالمقياس المكتشف (خطأ ≤ 1% — شرط قبول المرحلة)
  near(measure({ x: 100, y: 0 }, { x: 100 + 10 * p1.k, y: 0 }, s.chosen!.metersPerUnit), 10, 1);
  // صيغة العرض
  const v = toView(drawing, s);
  assert.equal(v.dims.length, 3);
  assert.ok(v.layers.some((l) => l.segs.length > 0));
});

test("صفحة ممسوحة: تُكتشف ويُطلب معايرة يدوية، وصورتها تُرمَّز PNG", async () => {
  const pdf = buildPdf([planPage(100, 100), { content: "", image: true }]);
  const { drawing, pageImage } = await readPdf(pdf, { page: 2, minVectorSegs: cfg.plan.scannedMinSegs.value });
  assert.equal(drawing.page, 2);
  assert.equal(drawing.kind, "pdf-raster");
  assert.ok(pageImage);
  const s = detectScale(drawing, cfg);
  assert.equal(s.scanned, true);
  assert.equal(s.chosen, null);
  assert.match(s.warnings[0], /ممسوحة/);
  const png = encodePng(pageImage!.width, pageImage!.height, pageImage!.rgba);
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  // فك IDAT والتحقق من البكسل الأول (رمادي 128)
  const len = new DataView(png.buffer, png.byteOffset + 33).getUint32(0);
  const raw = inflateSync(png.subarray(41, 41 + len));
  assert.equal(raw[0], 0);
  assert.equal(raw[1], 0x80);
  // المعايرة اليدوية بنقطتين
  const m = manualScale(drawing, { x: 0, y: 0 }, { x: 4, y: 0 }, 2, cfg)!;
  assert.equal(m.metersPerUnit, 0.5);
  assert.equal(m.checks.total, 0);
});

test("اختلاف الطرق: مقياس مكتوب 1:50 والأبعاد بمقياس 1:100 ⇐ تنبيه وتُعتمد الأبعاد", async () => {
  const { drawing } = await readPdf(buildPdf([planPage(100, 50)]), { minVectorSegs: cfg.plan.scannedMinSegs.value });
  const s = detectScale(drawing, cfg);
  assert.equal(s.chosen?.method, "dimensions");
  assert.equal(s.candidates.length, 2);
  assert.equal(s.agree, false);
  near(s.spreadPct!, 50, 1);
  assert.ok(s.warnings.some((w) => w.includes("غير متفقة")));
});

test("مقياس مكتوب بلا أبعاد ⇐ يُعتمد مع تنبيه بالتحقق", async () => {
  const p = planPage(100, 100);
  const noDims = (p.content as string)
    .split("\n")
    .filter((l: string) => !/\((10\.00|4\.50|5\.50)\)/.test(l))
    .join("\n");
  const { drawing } = await readPdf(buildPdf([{ content: noDims }]), { minVectorSegs: cfg.plan.scannedMinSegs.value });
  const s = detectScale(drawing, cfg);
  assert.equal(s.chosen?.method, "scale-text");
  near(1 / s.chosen!.metersPerUnit, 10 * MM, 0.01);
  assert.ok(s.warnings.some((w) => w.includes("لم يُتحقق")));
});

test("DXF بالمليمتر: الأبعاد المكتوبة ووحدات الملف متفقة", async () => {
  const dxf = buildDxf();
  const d = await readCad(new TextEncoder().encode(dxf), "dxf");
  const s = detectScale(d, cfg);
  assert.equal(s.chosen?.method, "dimensions");
  assert.equal(s.chosen?.dimUnit, "mm");
  near(s.chosen!.metersPerUnit, 0.001, 0.01);
  assert.equal(s.candidates[1]?.method, "cad-units");
  assert.equal(s.agree, true);
});

test("وحدة الأبعاد تُستنتج من مقاديرها", () => {
  assert.equal(guessDimUnit([4.5, 3.2, 10, 1.2], cfg), "m");
  assert.equal(guessDimUnit([450, 320, 1000, 120], cfg), "cm");
  assert.equal(guessDimUnit([4500, 3200, 10000, 1200], cfg), "mm");
});

test("بلا أبعاد ولا مقياس ولا وحدات ⇐ لا مقياس، والمعايرة اليدوية تتحقق بالأبعاد", () => {
  const d: Drawing = { kind: "cad", unit: "cad", segs: [], arcs: [], texts: [], dims: [], blocks: [], bbox: { x0: 0, y0: 0, x1: 1, y1: 1 }, warnings: [] };
  const s = detectScale(d, cfg);
  assert.equal(s.chosen, null);
  const withDims: Drawing = {
    ...d,
    dims: [
      { a: { x: 0, y: 0 }, b: { x: 200, y: 0 }, value: 4 },
      { a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, value: 2 },
      { a: { x: 0, y: 0 }, b: { x: 50, y: 0 }, value: 3 },
    ],
  };
  // معايرة: 200 وحدة = 4 م ⇐ 0.02 م/وحدة؛ البعدان الأولان يتوافقان والثالث لا
  const m = manualScale(withDims, { x: 0, y: 0 }, { x: 200, y: 0 }, 4, cfg)!;
  assert.equal(m.checks.total, 3);
  assert.equal(m.checks.matched, 2);
});
