// حماية الإنتاج: متغيرات التطوير والتجربة تمنع الإقلاع إلا في نسخة تجربة مقفلة
import { assertProductionEnv, FORBIDDEN_IN_PRODUCTION, forbiddenProductionVars } from "@/lib/env-guard";

let ok = 0, n = 0;
const check = (name: string, c: boolean, x?: unknown) => { n++; if (c) ok++; console.log(c ? "✓" : "✗", name, c ? "" : JSON.stringify(x ?? "")); };
const PROD = { NODE_ENV: "production" };
const LOCK = "qa:Correct-Horse-Battery-9";

check("الإنتاج النظيف: لا مخالفات", forbiddenProductionVars({ ...PROD, DATABASE_URL: "postgres://x", OTP_PROVIDER: "none" }).length === 0);
for (const k of FORBIDDEN_IN_PRODUCTION) {
  const bad = forbiddenProductionVars({ ...PROD, [k]: "true" });
  check(`الإنتاج: ${k} يمنع الإقلاع`, bad.length === 1 && bad[0] === k, bad);
}
check("الإنتاج: OTP_PROVIDER=console يمنع الإقلاع", forbiddenProductionVars({ ...PROD, OTP_PROVIDER: "console" }).join() === "OTP_PROVIDER=console");
check("الإنتاج: OTP_PROVIDER=sms_http مسموح", forbiddenProductionVars({ ...PROD, OTP_PROVIDER: "sms_http" }).length === 0);
check("قيمة false ما زالت «مضبوطة» (أي قيمة غير فارغة ممنوعة)", forbiddenProductionVars({ ...PROD, ALLOW_LOCAL_DB: "false" }).includes("ALLOW_LOCAL_DB"));
check("قيمة فارغة ليست مضبوطة", forbiddenProductionVars({ ...PROD, ALLOW_LOCAL_DB: "", STAFF_PASSWORD: "  " }).length === 0);
const many = forbiddenProductionVars({ ...PROD, STAGING_OTP_LOG: "true", ALLOW_LOCAL_DB: "true", STAFF_PASSWORD: "x" });
check("عدة مخالفات: كل الأسماء تُذكر", ["STAGING_OTP_LOG", "ALLOW_LOCAL_DB", "STAFF_PASSWORD"].every((k) => many.includes(k)), many);
check("نسخة تجربة مقفلة: مسموح", forbiddenProductionVars({ ...PROD, STAGING_BASIC_AUTH: LOCK, STAGING_OTP_LOG: "true", SITE_NOINDEX: "true" }).length === 0);
check("قفل ضعيف لا يعفي", forbiddenProductionVars({ ...PROD, STAGING_BASIC_AUTH: "qa:short", STAGING_OTP_LOG: "true" }).includes("STAGING_OTP_LOG"));
check("قفل بلا اسم مستخدم لا يعفي", forbiddenProductionVars({ ...PROD, STAGING_BASIC_AUTH: ":Correct-Horse-Battery-9", ALLOW_LOCAL_DB: "true" }).includes("ALLOW_LOCAL_DB"));
check("التطوير: لا فحص", forbiddenProductionVars({ NODE_ENV: "development", ALLOW_LOCAL_DB: "true", DEV_DISABLE_RATE_LIMIT: "true" }).length === 0);

// assertProductionEnv: يطبع الاسم لا القيمة، ويخرج برمز 1
const errs: string[] = [];
const orig = console.error;
console.error = (...a: unknown[]) => void errs.push(a.join(" "));
let code: number | null = null;
const fakeExit = ((c: number) => { code = c; }) as unknown as (c: number) => never;
assertProductionEnv({ ...PROD, ADMIN_PASSWORD: "Very-Secret-Value-123" }, fakeExit);
console.error = orig;
check("الرفض: خروج برمز 1", code === 1, code);
check("الرفض: اسم المتغير في السجل", errs.some((l) => l.includes("ADMIN_PASSWORD")), errs);
check("الرفض: القيمة لا تُطبع", !errs.some((l) => l.includes("Very-Secret-Value-123")), errs);
code = null;
assertProductionEnv({ ...PROD }, fakeExit);
check("الإنتاج النظيف: لا خروج", code === null);

console.log(`\n${ok}/${n} passed`);
process.exit(ok === n ? 0 : 1);
