/** حاسبة كلفة البناء: الذرعة بالملحقات، الهيكل بالكميات، تسليم المفتاح بسعر المتر، الإضافات، الترميز، ودمج الأسعار المحفوظة */
import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_COST_RATES } from "../../config/cost-estimator";
import { DEFAULT_INPUT, decodeInput, encodeInput, estimateCost, mergeRates, normalizeInput } from "../../lib/cost/engine";

const R = DEFAULT_COST_RATES;
const base = { ...DEFAULT_INPUT, gov: "baghdad" as const, groundArea: 160, floors: 2 as const, tanks: 0, supervision: false };
const line = (r: ReturnType<typeof estimateCost>, key: string) => r.lines.find((l) => l.key === key);

test("الذرعة: الطوابق + 30 م² ملحقات + غرفة السطح + البلكونات بنصف مساحتها", () => {
  const r = estimateCost({ ...base, roofArea: 20, balconyArea: 10 });
  assert.equal(r.ziraa.floors, 320);
  assert.equal(r.ziraa.annex, R.annexM2);
  assert.equal(r.ziraa.total, 320 + R.annexM2 + 20 + 5);
});

test("الهيكل بالكميات: كونكريت وحديد وطابوق × الأسعار، وأجور القالب والبناء للمتر", () => {
  const r = estimateCost({ ...base, scope: "structure" });
  const z = 320 + R.annexM2;
  assert.equal(line(r, "s.concrete")!.qty, z * R.qty.concreteM3);
  assert.equal(line(r, "s.steel")!.qty, (z * R.qty.steelKg) / 1000);
  assert.equal(line(r, "s.bricks")!.qty, (z * R.qty.bricks) / 1000);
  assert.equal(line(r, "s.formwork")!.rate, R.labor.formworkMulti);
  assert.equal(line(r, "s.masonry")!.rate, R.labor.masonryMulti);
  assert.ok(!r.lines.some((l) => l.group === "finishing"));
});

test("طابق واحد يأخذ أجور الطابق الواحد", () => {
  const r = estimateCost({ ...base, floors: 1 });
  assert.equal(line(r, "s.formwork")!.rate, R.labor.formworkSingle);
});

test("تسليم المفتاح = سعر المتر × الذرعة، والتشطيب = تسليم المفتاح − الهيكل", () => {
  const r = estimateCost({ ...base, scope: "turnkey", level: "normal" });
  const z = 320 + R.annexM2;
  assert.equal(r.subtotal, Math.round((z * R.turnkey.normal) / 1000) * 1000);
  assert.equal(line(r, "finishing")!.amount, r.subtotal - r.structureCost);
});

test("تشطيب فقط: بلا بنود هيكل، والمستويات مرتبة", () => {
  const r = estimateCost({ ...base, scope: "finishes" });
  assert.ok(!r.lines.some((l) => l.group === "structure"));
  const t = (level: "normal" | "good" | "premium" | "luxury") => estimateCost({ ...base, scope: "turnkey", level }).total;
  assert.ok(t("normal") < t("good") && t("good") < t("premium") && t("premium") < t("luxury"));
});

test("كلفة متر الهيكل معقولة (بين 120 و300 ألف)، وتسليم المفتاح العادي قريب من 450 ألف", () => {
  const s = estimateCost({ ...base, scope: "structure" }).perM2;
  assert.ok(s > 120_000 && s < 300_000, String(s));
  const t = estimateCost({ ...base, scope: "turnkey" }).perM2;
  assert.ok(Math.abs(t - R.turnkey.normal) < 30_000, String(t));
});

test("معامل المحافظة يضرب الأسعار", () => {
  const rates = mergeRates({ governorates: { basra: 1.1 } });
  const b = estimateCost({ ...base }, rates).structureCost;
  const e = estimateCost({ ...base, gov: "basra" }, rates).structureCost;
  assert.ok(Math.abs(e - b * 1.1) < 10_000);
});

test("الإشراف نسبة معلنة، والمدى حول الرقم الأوسط", () => {
  const r = estimateCost({ ...base, supervision: true });
  assert.ok(r.supervision > 0);
  assert.ok(r.low < r.total && r.total < r.high);
  assert.ok(r.months[0] <= r.months[1]);
});

test("المدخلات غير الصالحة تُضبط ضمن حدود معقولة", () => {
  const i = normalizeInput({ groundArea: -5, floors: 9, gov: "x", scope: "?", tanks: 99 });
  assert.equal(i.groundArea, 20);
  assert.equal(i.floors, 3);
  assert.equal(i.gov, DEFAULT_INPUT.gov);
  assert.equal(i.scope, DEFAULT_INPUT.scope);
  assert.equal(i.tanks, 20);
});

test("رابط المشاركة: ترميز ثم فك يعيد المدخلات نفسها، والروابط القديمة أو التالفة تُهمل", () => {
  const i = normalizeInput({ ...DEFAULT_INPUT, gov: "najaf", floors: 3, plans: "full", permit: true, roofArea: 40 });
  assert.deepEqual(decodeInput(encodeInput(i)), i);
  assert.equal(decodeInput("baghdad~150~2"), null);
  assert.equal(decodeInput(null), null);
});

test("الخرائط مبلغ مقطوع حسب النوع، والإجازة منفصلة", () => {
  const r = estimateCost({ ...base, plans: "arch", permit: true });
  assert.equal(line(r, "f.plans")!.amount, R.plans.arch);
  assert.equal(line(r, "f.permit")!.amount, R.permit);
  assert.equal(line(estimateCost({ ...base, plans: "full" }), "f.plans")!.amount, R.plans.full);
  assert.equal(line(estimateCost({ ...base }), "f.plans"), undefined);
});

test("دمج الأسعار المحفوظة: يقبل الأرقام الصالحة ويُبقي الافتراضي للباقي ويهمل المفاتيح القديمة", () => {
  const m = mergeRates({ price: { steelTon: 1_000_000, sandM3: "x" }, structure: { frame: 1 }, governorates: { basra: -1 } });
  assert.equal(m.price.steelTon, 1_000_000);
  assert.equal(m.price.sandM3, R.price.sandM3);
  assert.equal(m.governorates.basra, R.governorates.basra);
  assert.equal((m as Record<string, unknown>).structure, undefined);
  assert.deepEqual(mergeRates(null), R);
});
