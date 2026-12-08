// مسار الدخول القديم (lib/actions/auth.ts) باستدعاء الإجراءات مباشرة على خادم إنتاج محلي.
// التشغيل: next build ثم next start -p 3100 بقاعدة مؤقتة جديدة ومع:
//   OTP_PROVIDER=sms_http SMS_HTTP_URL=http://127.0.0.1:3299/send SMS_HTTP_TOKEN=prod-test-token
//   STAFF_PASSWORD=<قيمة اختبار من 12 حرفاً فأكثر> ADMIN_PHONES=07700000123,07700000124 ALLOW_LOCAL_DB=true ALLOW_LOCAL_STORAGE=true
// ثم: E2E_STAFF_PASSWORD=<القيمة نفسها> ACTION_PATH=account node tests/e2e/legacy-auth.e2e.mjs .next/server/server-reference-manifest.json
// ملاحظة: الإجراءات القديمة مسجّلة على صفحة /account فقط؛ الاستدعاء عبر /login يُحوَّل داخلياً ولا تُرسل فيه ترويسة الجلسة.
// اختبار المسار القديم (lib/actions/auth.ts) باستدعاء الإجراءات مباشرة على خادم إنتاج
import http from "node:http";
const STAFF_PW = process.env.E2E_STAFF_PASSWORD ?? (() => { throw new Error("اضبط E2E_STAFF_PASSWORD (القيمة نفسها الممررة للخادم في STAFF_PASSWORD)"); })();
import fs from "node:fs";
const BASE = "http://localhost:3100";
const man = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const ids = {};
for (const [id, v] of Object.entries(man.node)) if (v.filename === "lib/actions/auth.ts") ids[v.exportedName] = id;
let ok = 0, n = 0;
const check = (name, c, x) => { n++; if (c) ok++; console.log(c ? "✓" : "✗", name, x ?? ""); };
const inbox = [];
const gw = http.createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => { inbox.push(JSON.parse(b)); res.end("{}"); }); });
await new Promise((r) => gw.listen(3299, r));
const post = (p, body) => fetch(BASE + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

async function act(name, prev, fields) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append("_1_" + k, v);
  fd.append("0", JSON.stringify([prev, "$K1"])); // الجذر أخيراً كما يفعل React
  const r = await fetch(BASE + "/" + (process.env.ACTION_PATH ?? "login"), { method: "POST", redirect: "manual", headers: { "Next-Action": ids[name], Accept: "text/x-component", Origin: BASE }, body: fd });
  const text = await r.text();
  const cookies = r.headers.getSetCookie?.() ?? [];
  return { cookie: cookies.find((c) => c.startsWith("eng_session="))?.split(";")[0], headers: [...r.headers.entries()].filter(([k]) => /cookie/.test(k)), status: r.status, text, session: cookies.some((c) => /eng_session=[^;]+/.test(c) && !/eng_session=;/.test(c)), redirect: r.headers.get("x-action-redirect") };
}

check("معرّفات الإجراءات القديمة موجودة في البناء", ["loginAction", "requestCode", "verifyStaff", "verifyCode"].every((k) => ids[k]), ids);

// عميل حقيقي مسجّل عبر API برمز وصل للبوابة
const local = "078" + String(Math.floor(1e7 + Math.random() * 8.9e7)).slice(0, 8);
const e164 = "+964" + local.slice(1);
await post("/api/v1/auth/otp", { phone: local, purpose: "register" });
const code = inbox.at(-1)?.message.match(/(\d{6})/)?.[1];
const reg = await post("/api/v1/auth/register", { phone: local, code, password: "Test-pass-2026", fullName: "عميل اختبار قديم", accountType: "customer", governorate: "بغداد", acceptTerms: true });
check("تسجيل عميل عبر API", reg.status === 201, reg.status);
const smsBefore = inbox.length;

// 1) الدخول بالرقم وحده
for (const name of ["loginAction", "requestCode"]) {
  const r = await act(name, { step: "phone" }, { phone: local });
  check(`${name}: رقم العميل وحده → مرفوض بلا جلسة`, !r.session && r.text.includes("الدخول بالرقم وحده متوقف"), { status: r.status, redirect: r.redirect });
}
const rNew = await act("loginAction", { step: "phone" }, { phone: "07811112222" });
check("loginAction: رقم غير مسجل → مرفوض بلا إنشاء حساب ولا جلسة", !rNew.session && rNew.text.includes("الدخول بالرقم وحده متوقف"));
check("لم تُرسل أي رسالة من المسار القديم", inbox.length === smsBefore, inbox.length - smsBefore);

// 2) تزوير حالة «الفريق» لرقم عميل مع كلمة مرور الفريق الصحيحة
for (const [name, extra] of [["loginAction", { intent: "staff" }], ["verifyStaff", {}]]) {
  const r = await act(name, { step: "staff", phone: e164 }, { ...extra, password: STAFF_PW });
  check(`${name}: حالة فريق مزورة لرقم عميل → مرفوض بلا جلسة`, !r.session && r.text.includes("لحسابات فريق المنصة فقط"), { status: r.status });
}
// 3) تزوير حالة «الرمز» برمز مخمّن
for (const [name, extra] of [["loginAction", { intent: "verify" }], ["verifyCode", {}]]) {
  const r = await act(name, { step: "code", phone: e164, channel: "sms" }, { ...extra, code: "123456" });
  check(`${name}: حالة رمز مزورة ورمز مخمّن → مرفوض بلا جلسة`, !r.session && !r.redirect, { status: r.status, snip: r.text.slice(-160) });
}
// 4) رمز التسجيل المستهلك لا يصلح للدخول
const r4 = await act("verifyCode", { step: "code", phone: e164, channel: "sms" }, { code });
check("رمز التسجيل المستعمل لا يفتح جلسة عبر المسار القديم", !r4.session && !r4.redirect);

// 5) رقم مدير أولي (ADMIN_PHONES): كلمة خاطئة ثم صحيحة
const admin = "+9647700000123";
const bad = await act("loginAction", { step: "staff", phone: admin }, { intent: "staff", password: "wrong-password-x" });
check("مدير أولي بكلمة فريق خاطئة → مرفوض", !bad.session && bad.text.includes("كلمة المرور غير صحيحة"));
const good = await act("loginAction", { step: "staff", phone: admin }, { intent: "staff", password: STAFF_PW });
console.log("set-cookie:", [...(good.headers ?? [])]); check("مدير أولي بكلمة الفريق الصحيحة → جلسة (مسار الاسترداد الموثّق)", good.session && !!good.redirect, { redirect: good.redirect });

// 5ب) بعد أن يعيّن المدير كلمة مرور خاصة، لا تقبل كلمة الفريق المشتركة لحسابه
{
  const ch = new FormData(); ch.append("_1_password", "Admin-own-pass-2026"); ch.append("_1_confirm", "Admin-own-pass-2026"); ch.append("0", JSON.stringify([{}, "$K1"]));
  const cid = Object.entries(man.node).find(([, v]) => v.exportedName === "changePasswordAction")[0];
  const r = await fetch(BASE + "/account/password", { method: "POST", redirect: "manual", headers: { "Next-Action": cid, Accept: "text/x-component", Origin: BASE, Cookie: good.cookie ?? "" }, body: ch });
  const t = await r.text();
  check("المدير عيّن كلمة مرور خاصة", t.includes("\"saved\":true"), t.slice(-120));
  const again = await act("verifyStaff", { step: "staff", phone: admin }, { password: STAFF_PW });
  check("بعدها: كلمة الفريق المشتركة لا تفتح حسابه عبر المسار القديم", !again.session && again.text.includes("لهذا الحساب كلمة مرور خاصة"));
}
// 6) حدّ المحاولات الخاطئة لكلمة الفريق
let last;
const admin2 = "+9647700000124";
for (let i = 0; i < 6; i++) last = await act("verifyStaff", { step: "staff", phone: admin2 }, { password: "wrong-" + i });
const locked = await act("verifyStaff", { step: "staff", phone: admin2 }, { password: STAFF_PW });
check("المحاولات الخاطئة رُفضت", last && !last.session && last.text.includes("كلمة المرور غير صحيحة") || last.text.includes("محاولات خاطئة"));
check("بعد 5 محاولات خاطئة يُقفل حتى مع الكلمة الصحيحة", !locked.session && locked.text.includes("محاولات خاطئة كثيرة"));

// 7) طلب بلا Origin مطابق (CSRF) يُرفض
const fd = new FormData(); fd.append("_1_password", STAFF_PW); fd.append("0", JSON.stringify([{ step: "staff", phone: admin }, "$K1"]));
const cs = await fetch(BASE + "/login", { method: "POST", redirect: "manual", headers: { "Next-Action": ids.verifyStaff, Accept: "text/x-component", Origin: "https://evil.example" }, body: fd });
check("أصل مختلف (CSRF) → رفض", cs.status >= 400 && !(cs.headers.getSetCookie?.() ?? []).some((c) => c.startsWith("eng_session=")), cs.status);

console.log(`\n${ok}/${n} passed`);
gw.close();
