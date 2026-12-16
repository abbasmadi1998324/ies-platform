// فحص خادم إنتاج محلي (next start على المنفذ 3100، قاعدة مؤقتة) — node tests/e2e/prod-check.mjs none|sms
// none: بلا مزوّد رسائل. sms: شغّل الخادم مع OTP_PROVIDER=sms_http و SMS_HTTP_URL=http://127.0.0.1:3299/send و SMS_HTTP_TOKEN=prod-test-token (بوابة وهمية يشغلها هذا الملف)
import http from "node:http";
const BASE = "http://localhost:3100";
// خادم إنتاج محلي بقاعدة مؤقتة (ALLOW_LOCAL_DB) لا يقلع إلا كنسخة تجربة مقفلة (lib/env-guard.ts):
// شغّله مع STAGING_BASIC_AUTH=… ومرّر القيمة نفسها هنا في E2E_BASIC_AUTH لتُرسل مع كل طلب إلى الخادم.
if (process.env.E2E_BASIC_AUTH) {
  const basic = "Basic " + Buffer.from(process.env.E2E_BASIC_AUTH).toString("base64");
  const nativeFetch = globalThis.fetch;
  globalThis.fetch = (input, init = {}) => {
    if (!String(input instanceof Request ? input.url : input).startsWith(BASE)) return nativeFetch(input, init);
    const headers = new Headers(init.headers);
    if (!headers.has("authorization")) headers.set("authorization", basic);
    return nativeFetch(input, { ...init, headers });
  };
}
const MODE = process.argv[2];
let ok = 0, n = 0;
const check = (name, c, x) => { n++; if (c) ok++; console.log(c ? "✓" : "✗", name, x ?? ""); };
const inbox = [];
let server;
if (MODE === "sms") {
  server = http.createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { inbox.push({ ...JSON.parse(b), auth: req.headers.authorization }); res.end("{}"); }); });
  await new Promise((r) => server.listen(3299, r));
}
const post = (p, body) => fetch(BASE + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const phone = "078" + String(Math.floor(1e7 + Math.random() * 8.9e7)).slice(0, 8);

const home = await fetch(BASE + "/");
check("لا ترويسة X-Powered-By", !home.headers.get("x-powered-by"));
check("CSP بلا unsafe-eval في الإنتاج", (home.headers.get("content-security-policy") ?? "").includes("frame-ancestors 'none'") && !(home.headers.get("content-security-policy") ?? "").includes("unsafe-eval"));
check("HSTS في الإنتاج", (home.headers.get("strict-transport-security") ?? "").includes("max-age="));
check("X-Frame-Options و nosniff", home.headers.get("x-frame-options") === "DENY" && home.headers.get("x-content-type-options") === "nosniff");
for (const p of ["/engineers/x-none", "/companies/x-none", "/services/x-none", "/services/architectural-design/x-none", "/nothing-here"]) {
  const r = await fetch(BASE + p);
  const t = await r.text();
  check(`404 حقيقي: ${p}`, r.status === 404 && t.includes("الصفحة غير موجودة"), r.status);
}
const svc = await fetch(BASE + "/services/architectural-design/multi-storey-house");
check("صفحة خدمة موجودة → 200", svc.status === 200, svc.status);

const reg = await (await fetch(BASE + "/register")).text();
if (MODE === "none") {
  check("بلا مزوّد: صفحة التسجيل تعلن توقف إنشاء الحسابات", reg.includes("متوقف") || reg.includes("غير مفعّلة"));
  const r = await post("/api/v1/auth/otp", { phone, purpose: "register" });
  check("بلا مزوّد: API الرمز → 503", r.status === 503, r.status);
  const r2 = await post("/api/v1/auth/register", { phone, code: "123456", password: "Test-pass-2026", fullName: "اختبار", accountType: "customer", governorate: "بغداد", acceptTerms: true });
  check("بلا مزوّد: لا تسجيل عبر API", r2.status >= 400, r2.status);
} else {
  const r = await post("/api/v1/auth/otp", { phone, purpose: "register" });
  const j = await r.json();
  check("sms_http: الإرسال نجح", r.status === 200, r.status);
  check("sms_http: لا devCode في الإنتاج", !JSON.stringify(j).includes("devCode"), j);
  const sms = inbox.at(-1);
  check("البوابة استلمت الرسالة والمفتاح", !!sms && sms.auth === "Bearer prod-test-token" && sms.to.endsWith(phone.slice(1)) && /\d{6}/.test(sms.message), sms && { to: sms.to });
  const code = sms?.message.match(/(\d{6})/)?.[1];
  const bad = await post("/api/v1/auth/register", { phone, code: code === "000000" ? "111111" : "000000", password: "Test-pass-2026", fullName: "اختبار الإنتاج", accountType: "customer", governorate: "بغداد", acceptTerms: true });
  check("رمز خاطئ → رفض", bad.status >= 400, bad.status);
  const good = await post("/api/v1/auth/register", { phone, code, password: "Test-pass-2026", fullName: "اختبار الإنتاج", accountType: "customer", governorate: "بغداد", acceptTerms: true });
  check("الرمز الصحيح → حساب", good.status === 201, good.status);
  const again = await post("/api/v1/auth/otp", { phone, purpose: "register" });
  check("الرقم المسجّل لا يُرسل له رمز تسجيل", again.status === 409, again.status);
  check("صفحة التسجيل مفتوحة مع المزوّد", !reg.includes("متوقف مؤقتاً"));
}
console.log(`\n${ok}/${n} passed`);
server?.close();
process.exit(0);
