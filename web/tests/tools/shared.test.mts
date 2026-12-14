/**
 * قسم الأدوات — المرحلة 1: الإطار المشترك ومؤشر الأسعار.
 * النتائج المتوقعة من tools-spec/test-cases.json (منسوخ إلى tests/tools/test-cases.json)، والفرق المسموح ≤ 0.5%.
 * حالات مؤشر الأسعار مكتوبة من نص المواصفة (لا توجد لها دالة في المحرك المرجعي).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { DEFAULT_TOOL_CONFIG as D, PRICE_KEYS, GOVERNORATES } from "../../config/tools";
import { tafqeet } from "../../lib/tools/shared/tafqeet";
import { ceilInt, pyRound, quantileInc, r2 } from "../../lib/tools/shared/num";
import { mixSplit } from "../../lib/tools/shared/mix";
import { accuracyLabel } from "../../lib/tools/shared/accuracy";
import { DEFAULT_TIERS, mergeTiers, tierAllows, tierOf } from "../../lib/tools/shared/access";
import { PRICE_PENDING_MESSAGE, priceFor, pricesForCost, summarizePrice, withoutOutliers, type PriceReportLike, type SummaryTable } from "../../lib/tools/prices/engine";
import { scanLiterals } from "../support/literal-scan.mjs";

type Case = { tool: string; function: string; input: Record<string, unknown>; expected: unknown };
const cases: Case[] = JSON.parse(readFileSync(join(process.cwd(), "tests", "tools", "test-cases.json"), "utf8"));
const TOL = 0.005;
const within = (got: number, want: number, label = "") =>
  assert.ok(want === 0 ? Math.abs(got) < 1e-9 : Math.abs(got - want) / Math.abs(want) <= TOL, `${label}: ${got} ≠ ${want} (> 0.5%)`);

/* ───────── الإعدادات ───────── */

test("الإعدادات: الأسعار كلها null ولا توجد test_prices في إعدادات الإنتاج", () => {
  assert.equal("test_prices" in D, false);
  for (const k of PRICE_KEYS) assert.equal(D.prices[k].value, null, k);
  assert.equal(GOVERNORATES.length, 18);
  assert.equal(D.price_index.allow_governorate_fallback, false);
});

/* ───────── التفقيط (test-cases.json) ───────── */

test("التفقيط: كل حالات test-cases.json حرفياً", () => {
  const t = cases.filter((c) => c.function === "tafqeet");
  assert.equal(t.length, 3);
  for (const c of t) assert.equal(tafqeet(c.input.amount as number), c.expected);
  const pay = cases.find((c) => c.function === "payment_certificate")!;
  const exp = pay.expected as { net_payable: number; net_in_words: string };
  assert.equal(tafqeet(exp.net_payable), exp.net_in_words);
});

test("التفقيط: «مئتان» كما في المرجع، والصفر", () => {
  assert.equal(tafqeet(200), "فقط مئتان دينار عراقي لا غير");
  assert.equal(tafqeet(0), "فقط صفر دينار عراقي لا غير");
  assert.equal(tafqeet(3_000_000), "فقط ثلاثة ملايين دينار عراقي لا غير");
  assert.equal(tafqeet(11_000), "فقط أحد عشر ألف دينار عراقي لا غير");
});

/* ───────── التقريب المطابق لـ Python ───────── */

test("التقريب: سلوك Python (التعادل للزوجي، والقيمة الثنائية الفعلية)", () => {
  assert.equal(pyRound(2.5), 2);
  assert.equal(pyRound(3.5), 4);
  assert.equal(pyRound(0.125, 2), 0.12);
  assert.equal(pyRound(0.375, 2), 0.38);
  assert.equal(pyRound(2.675, 2), 2.67); // 2.67499999… ثنائياً
  assert.equal(pyRound(-1.005, 2), -1);
  assert.equal(r2(376.4705882), 376.47);
  assert.equal(ceilInt(15.000000000001), 15);
  assert.equal(ceilInt(14.2), 15);
});

/* ───────── تحليل الخلطة (حالة concrete في test-cases.json) ───────── */

test("mix_split: صبة سقف C25 خلطة موقعية تطابق test-cases.json", () => {
  const c = cases.find((x) => x.function === "concrete" && x.input.site_mix === true)!;
  const K = D.coefficients;
  const v = (c.input.volume_m3 as number) * (1 + K.waste_concrete);
  const got = mixSplit(K, v, K.concrete_mixes.C25, K.dry_factor_concrete);
  const want = c.expected as Record<string, number>;
  within(r2(v), want.with_waste_m3, "with_waste_m3");
  within(got.cement_kg, want.cement_kg, "cement_kg");
  assert.equal(got.cement_bags, want.cement_bags);
  within(got.sand_m3, want.sand_m3, "sand_m3");
  within(got.gravel_m3!, want.gravel_m3, "gravel_m3");
});

/* ───────── الأرباع (QUARTILE.INC) ───────── */

test("الأرباع بالاستيفاء الخطي مثل QUARTILE.INC", () => {
  assert.equal(quantileInc([1, 2, 3, 4], 0.25), 1.75);
  assert.equal(quantileInc([1, 2, 3, 4], 0.75), 3.25);
  assert.equal(quantileInc([7], 0.25), 7);
  assert.equal(quantileInc([], 0.5), null);
  // 10 قيم متقاربة وواحدة شاذة
  const { kept, outliers } = withoutOutliers([100, 101, 99, 102, 98, 100, 101, 99, 100, 300], 1.5);
  assert.equal(outliers, 1);
  assert.ok(!kept.includes(300));
});

/* ───────── مؤشر الأسعار ───────── */

const PI = D.price_index;
const rep = (amount: number, reportedOn: string, source = "platform", extra: Partial<PriceReportLike> = {}): PriceReportLike => ({ amount, currency: "IQD", reportedOn, source, status: "active", ...extra });

test("المؤشر: لا تقارير ⇐ «قيد التحديث» بلا سعر", () => {
  const s = summarizePrice([], { today: "2026-12-14", fx: 1690, cfg: PI });
  assert.equal(s.status, "missing");
  assert.equal(s.value, null);
});

test("المؤشر: 3 تقارير منها مورد ⇐ «موثّق»، والسعر = الوسيط", () => {
  const s = summarizePrice([rep(1_500_000, "2026-12-10", "supplier"), rep(1_520_000, "2026-12-12"), rep(1_560_000, "2026-12-13", "user")], { today: "2026-12-14", fx: 1690, cfg: PI });
  assert.equal(s.status, "verified");
  assert.equal(s.value, 1_520_000);
  assert.equal(s.reports, 3);
  assert.equal(s.suppliers, 1);
  assert.equal(s.lastDate, "2026-12-13");
});

test("المؤشر: 3 تقارير بلا مورد، أو أقل من 3 ⇐ «استرشادي»", () => {
  assert.equal(summarizePrice([rep(1, "2026-12-10"), rep(1, "2026-12-11"), rep(1, "2026-12-12", "user")], { today: "2026-12-14", fx: null, cfg: PI }).status, "indicative");
  assert.equal(summarizePrice([rep(1, "2026-12-10", "supplier"), rep(1, "2026-12-11", "supplier")], { today: "2026-12-14", fx: null, cfg: PI }).status, "indicative");
});

test("المؤشر: الشاذ يُستبعد من الوسيط", () => {
  const r = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"].map((d, i) => rep([120_000, 118_000, 122_000, 121_000, 119_000][i] ?? 400_000, d, i === 0 ? "supplier" : "platform"));
  const s = summarizePrice(r, { today: "2026-12-07", fx: null, cfg: PI });
  assert.equal(s.outliers, 1);
  assert.equal(s.value, 120_000);
});

test("المؤشر: النافذة آخر 14 يوماً منذ آخر تقرير، والاتجاه عن الأسبوعين السابقين", () => {
  const s = summarizePrice([rep(100_000, "2026-11-20"), rep(100_000, "2026-11-25"), rep(110_000, "2026-12-05", "supplier"), rep(110_000, "2026-12-08"), rep(110_000, "2026-12-10")], {
    today: "2026-12-14",
    fx: null,
    cfg: PI,
  });
  assert.equal(s.reports, 3); // 20 و25 تشرين الثاني خارج النافذة (تبدأ 27/11)
  assert.equal(s.value, 110_000);
  within(s.trendPct!, 10, "trend");
});

test("المؤشر: أكثر من 30 يوماً بلا تحديث ⇐ «قديم» ولا يُستعمل في الكلفة", () => {
  const s = summarizePrice([rep(1, "2026-11-01", "supplier"), rep(1, "2026-11-02"), rep(1, "2026-11-03")], { today: "2026-12-14", fx: null, cfg: PI });
  assert.equal(s.status, "stale");
  const table: SummaryTable = { basra: { cement_ton: s } };
  const p = priceFor("cement_ton", "basra", table, D);
  assert.equal(p.ok, false);
  if (!p.ok) {
    assert.equal(p.reason, "stale");
    assert.equal(p.message, PRICE_PENDING_MESSAGE);
  }
});

test("المؤشر: 30 يوماً بالضبط ما زال صالحاً، و31 قديم", () => {
  const base = [rep(1, "2026-11-14", "supplier"), rep(1, "2026-11-14"), rep(1, "2026-11-14")];
  assert.equal(summarizePrice(base, { today: "2026-12-14", fx: null, cfg: PI }).status, "verified");
  assert.equal(summarizePrice(base, { today: "2026-12-15", fx: null, cfg: PI }).status, "stale");
});

test("المؤشر: التقرير بالدولار يُحوّل بسعر الصرف، وبدونه يُستبعد", () => {
  const r = [rep(900, "2026-12-10", "supplier", { currency: "USD" })];
  const s = summarizePrice(r, { today: "2026-12-14", fx: 1690, cfg: PI });
  assert.equal(s.value, 1_521_000);
  const n = summarizePrice(r, { today: "2026-12-14", fx: null, cfg: PI });
  assert.equal(n.status, "missing");
  assert.equal(n.skippedUsd, 1);
});

test("المؤشر: التقرير المرفوض لا يدخل الحساب", () => {
  const s = summarizePrice([rep(1_000, "2026-12-10", "supplier", { status: "rejected" })], { today: "2026-12-14", fx: null, cfg: PI });
  assert.equal(s.status, "missing");
});

test("المحافظة بلا سعر ⇐ «قيد التحديث»، ولا رجوع لمحافظة أخرى إلا بتفعيل صريح", () => {
  const bag = summarizePrice([rep(120_000, "2026-12-10", "supplier"), rep(120_000, "2026-12-11"), rep(120_000, "2026-12-12")], { today: "2026-12-14", fx: null, cfg: PI });
  const table: SummaryTable = { baghdad: { cement_ton: bag } };
  assert.equal(priceFor("cement_ton", "basra", table, D).ok, false);
  const on = { ...D, price_index: { ...D.price_index, allow_governorate_fallback: true }, governorates: { ...D.governorates, basra: { price_factor: 1.1 } } };
  const p = priceFor("cement_ton", "basra", table, on);
  assert.equal(p.ok, true);
  if (p.ok) {
    assert.equal(p.fallbackFrom, "baghdad");
    within(p.value, 132_000, "fallback × factor");
  }
});

test("الكلفة تحتاج كل أسعارها: مادة واحدة ناقصة توقف العرض، وأقدم تاريخ يظهر في الشارة", () => {
  const mk = (d: string) => summarizePrice([rep(10, d, "supplier"), rep(10, d), rep(10, d)], { today: "2026-12-14", fx: null, cfg: PI });
  const table: SummaryTable = { basra: { cement_ton: mk("2026-12-01"), sand_m3: mk("2026-12-10") } };
  const miss = pricesForCost(["cement_ton", "sand_m3", "gravel_m3"], "basra", table, D);
  assert.equal(miss.ok, false);
  if (!miss.ok) assert.deepEqual(miss.missing, ["gravel_m3"]);
  const ok = pricesForCost(["cement_ton", "sand_m3"], "basra", table, D);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.oldestDate, "2026-12-01");
    assert.equal(accuracyLabel("C", ok.oldestDate), "تقدير سوقي ±10% — أسعار بتاريخ 2026-12-01");
  }
});

/* ───────── الباقات ───────── */

test("الباقات: الزائر مجاني، المسجّل مسجّل، المنحة السارية مدفوع، والمنتهية أو الملغاة لا", () => {
  const now = new Date("2026-12-14T10:00:00Z");
  assert.equal(tierOf(null, [], now), "free");
  assert.equal(tierOf({ role: "client" }, [], now), "registered");
  assert.equal(tierOf({ role: "admin" }, [], now), "paid");
  assert.equal(tierOf({ role: "engineer" }, [{ expiresAt: null, revokedAt: null }], now), "paid");
  assert.equal(tierOf({ role: "engineer" }, [{ expiresAt: new Date("2026-12-13T00:00:00Z"), revokedAt: null }], now), "registered");
  assert.equal(tierOf({ role: "engineer" }, [{ expiresAt: null, revokedAt: new Date("2026-12-14T09:00:00Z") }], now), "registered");
  assert.ok(tierAllows("paid", "registered"));
  assert.ok(!tierAllows("registered", "paid"));
});

test("الباقات: القيم المحفوظة تُدمج مع الافتراضي وتُتجاهل القيم غير المعروفة", () => {
  const t = mergeTiers({ "finishes.pdf": "free", "rebar.bbs": "gold", unknown: "paid" });
  assert.equal(t["finishes.pdf"], "free");
  assert.equal(t["rebar.bbs"], DEFAULT_TIERS["rebar.bbs"]);
  assert.equal("unknown" in t, false);
});

/* ───────── لا أرقام هندسية في المحركات ───────── */

test("لا أرقام هندسية ثابتة في محركات الأدوات (عدا 0 و1 و2)", () => {
  assert.deepEqual(scanLiterals(join(process.cwd(), "lib", "tools", "prices"), { strip: true }), []);
});
