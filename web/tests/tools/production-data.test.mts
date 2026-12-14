/**
 * ضمان أن الإنتاج يبدأ نظيفاً في قسم الأدوات:
 * - الإعدادات تبدأ من config/tools/iraq-defaults.json (الإصدار 0) بلا أسعار اختبار.
 * - لا ترحيل يُدخل بيانات في جداول الأدوات (تقارير أسعار، إصدارات إعدادات، سعر صرف، نتائج، منح) أو مفاتيح tools.* في الإعدادات.
 * - أسعار الاختبار لا تُستورد خارج مجلد الاختبارات.
 * - قاعدة التطوير (web/.data) خارج git، فلا تنتقل بياناتها مع الشيفرة.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { DEFAULT_CONFIG_VERSION, DEFAULT_TOOL_CONFIG, PRICE_KEYS } from "../../config/tools";

const WEB = process.cwd();
const TOOL_TABLES = ["tool_config_versions", "price_reports", "fx_rates", "tool_results", "tool_paid_grants"];

test("الإعدادات الأولى = iraq-defaults.json (الإصدار 0) بلا أسعار", () => {
  assert.equal(DEFAULT_CONFIG_VERSION, 0);
  assert.equal("test_prices" in DEFAULT_TOOL_CONFIG, false);
  for (const k of PRICE_KEYS) assert.equal(DEFAULT_TOOL_CONFIG.prices[k].value, null, k);
});

test("لا ترحيل يُدخل أو يعدّل بيانات في جداول الأدوات أو مفاتيح tools.*", () => {
  const dir = join(WEB, "drizzle");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql"))) {
    const sql = readFileSync(join(dir, f), "utf8").toLowerCase();
    for (const t of TOOL_TABLES) {
      assert.ok(!new RegExp(`insert\\s+into\\s+"?${t}"?`).test(sql), `${f}: INSERT INTO ${t}`);
      assert.ok(!new RegExp(`update\\s+"?${t}"?\\s+set`).test(sql), `${f}: UPDATE ${t}`);
      assert.ok(!new RegExp(`copy\\s+"?${t}"?`).test(sql), `${f}: COPY ${t}`);
    }
    assert.ok(!/'tools\./.test(sql), `${f}: يذكر مفتاح إعدادات tools.*`);
  }
});

function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|mts|mjs|js|json)$/.test(name)) out.push(p);
  }
  return out;
}

test("أسعار الاختبار (test-prices.json) لا تُستعمل خارج مجلد الاختبارات", () => {
  for (const d of ["app", "lib", "components", "config", "scripts"]) {
    for (const f of walk(join(WEB, d))) {
      const src = readFileSync(f, "utf8");
      // الاستيراد فقط (الشرح في التعليقات مسموح)
      assert.ok(!/(from\s+|import\(\s*|require\(\s*)["'][^"']*test-prices/.test(src), f);
      assert.ok(!/\.test_prices\b|\["test_prices"\]/.test(src), f);
    }
  }
});

test("قاعدة التطوير خارج git", () => {
  const ignore = readFileSync(join(WEB, ".gitignore"), "utf8");
  assert.ok(/^\/\.data\/$/m.test(ignore));
});
