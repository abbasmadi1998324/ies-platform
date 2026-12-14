/** تعديل إعدادات الأدوات من الإدارة: المسارات المسموحة، الأنواع، التغيير الكبير، وثبات البنية */
import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_TOOL_CONFIG } from "../../config/tools";
import { applyConfigChanges, configValueAt, editableLeaves, sameShape } from "../../lib/tools/shared/config-edit";

const base = DEFAULT_TOOL_CONFIG as unknown as Record<string, unknown>;

test("القيم القابلة للتعديل: أرقام وقوائم أرقام ومفاتيح منطقية فقط، ولا أسعار", () => {
  const leaves = editableLeaves(base);
  assert.ok(leaves.length > 200);
  assert.ok(leaves.every((l) => !l.path.startsWith("prices.")));
  assert.ok(leaves.some((l) => l.path === "coefficients.waste_concrete"));
  assert.ok(leaves.some((l) => l.path === "price_index.allow_governorate_fallback" && l.value === false));
  assert.ok(!leaves.some((l) => l.path.endsWith(".source") || l.path.includes("$")));
});

test("التعديل ينتج نسخة جديدة ولا يغيّر الأصل، والبنية ثابتة", () => {
  const before = configValueAt(base, "coefficients.waste_concrete");
  const { data, diffs } = applyConfigChanges(base, { "coefficients.waste_concrete": 0.04, "price_index.allow_governorate_fallback": true });
  assert.equal(configValueAt(base, "coefficients.waste_concrete"), before);
  assert.equal(configValueAt(data, "coefficients.waste_concrete"), 0.04);
  assert.equal(diffs.length, 2);
  assert.ok(sameShape(base, data));
});

test("التغيير الكبير يُعلَّم، والصغير لا", () => {
  const w = configValueAt(base, "coefficients.waste_concrete") as number;
  assert.equal(applyConfigChanges(base, { "coefficients.waste_concrete": w * 1.1 }).diffs[0].large, false);
  assert.equal(applyConfigChanges(base, { "coefficients.waste_concrete": w * 3 }).diffs[0].large, true);
});

test("الرفض: مسار غير معروف، سعر مادة، نوع خاطئ، سالب، قائمة فارغة", () => {
  assert.throws(() => applyConfigChanges(base, { "coefficients.nope": 1 }));
  assert.throws(() => applyConfigChanges(base, { "prices.cement_ton.value": 100 }));
  assert.throws(() => applyConfigChanges(base, { "coefficients.waste_concrete": "0.1" }));
  assert.throws(() => applyConfigChanges(base, { "coefficients.waste_concrete": -1 }));
  assert.throws(() => applyConfigChanges(base, { "coefficients.concrete_mixes.C25": [] }));
  assert.throws(() => applyConfigChanges(base, { "price_index.allow_governorate_fallback": 1 }));
});

test("sameShape يرفض بنية ناقصة أو مختلفة", () => {
  const broken = structuredClone(base) as Record<string, Record<string, unknown>>;
  delete broken.coefficients.waste_concrete;
  assert.equal(sameShape(base, broken), false);
  assert.equal(sameShape(base, { ...base, extra: 1 }), false);
});
