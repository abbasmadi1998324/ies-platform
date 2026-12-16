// اختبار أمني عبر المتصفح (Edge/Chrome عبر CDP) على خادم التطوير http://localhost:3000
// يتطلب: E2E_ADMIN_PASSWORD (كلمة مرور المدير الأول، تُعيَّن بـ scripts/set-admin-password.mjs) و E2E_ADMIN_PHONE (افتراضي 07700000001)
// الاستخدام: node tests/e2e/security.e2e.mjs <مجلد-النتائج>
const ADMIN_PW = process.env.E2E_ADMIN_PASSWORD ?? (() => { throw new Error("اضبط E2E_ADMIN_PASSWORD"); })();
// حسابات الاختبار (قديم بلا كلمة مرور + غير موثّقين) يجهزها tests/support/seed-security-fixtures.mts في القاعدة المعزولة قبل تشغيل الخادم
const FIXTURES = JSON.parse((await import("node:fs")).readFileSync(process.env.E2E_FIXTURES ?? (() => { throw new Error("اضبط E2E_FIXTURES (ملف ناتج seed-security-fixtures)"); })(), "utf8"));
const ADMIN_PHONE = process.env.E2E_ADMIN_PHONE ?? "07700000001";
import { spawn } from "node:child_process";
import { assertPortFree, guardBrowser } from "../support/browser.mjs";
import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const OUT = (await import("node:path")).resolve(process.argv[2]);
const rnd = () => "078" + String(Math.floor(1e7 + Math.random() * 8.9e7)).slice(0, 8);
const BASE = "http://localhost:3000";
const EDGE = process.env.E2E_BROWSER ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PORT = 9352;
mkdirSync(OUT, { recursive: true });
const PDF = join(OUT, "plan.pdf");
writeFileSync(PDF, "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");

const profile = mkdtempSync(join(tmpdir(), "edge-e2e-"));
await assertPortFree(PORT);
const edge = spawn(EDGE, ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const stopBrowser = guardBrowser(edge, profile);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let targets;
for (let i = 0; i < 60; i++) {
  try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); break; } catch { await sleep(250); }
}
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let mid = 0; const pending = new Map(); const consoleErrors = [];
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") consoleErrors.push(m.params.exceptionDetails?.exception?.description?.slice(0, 300));
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") consoleErrors.push(m.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++mid; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error("eval: " + r.result.exceptionDetails.exception?.description);
  return r.result?.result?.value;
};
const shot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }); writeFileSync(join(OUT, name), Buffer.from(r.result.data, "base64")); };
const waitFor = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(expr)) return true; } catch {} await sleep(200); } return false; };
const go = async (path) => { await send("Page.navigate", { url: BASE + path }); await sleep(400); await waitFor(`document.readyState === "complete"`); await sleep(1200); };
const log = []; const check = (name, ok, extra) => { log.push({ name, ok: !!ok, ...(extra ? { extra } : {}) }); console.log(ok ? "✓" : "✗", name, extra ?? ""); };

// أدوات داخل الصفحة
const helpers = `
window.__set = (el, v) => { const proto = el.tagName==='SELECT'?HTMLSelectElement.prototype: el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto,'value').set.call(el, v); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); };
window.__btn = (t) => [...document.querySelectorAll('button,a')].find(b => b.textContent.trim().includes(t) && !b.disabled);
// التبويبات: يُفتح تبويب العنصر قبل استخدامه كما يفعل المستخدم
window.__reveal = (el) => { const p = el && el.closest('[role=tabpanel][hidden]'); if (p) document.getElementById(p.getAttribute('aria-labelledby'))?.click(); return el; };
window.__click = (t) => { const b = window.__btn(t); if (!b) return false; window.__reveal(b); b.click(); return true; };
`;
const h = () => ev(helpers);
// نص الصفحة بكل تبويباتها: تُظهر لوحات التبويبات المخفية لحظة القراءة ثم تُعاد كما كانت (التبويبات تنظيم عرض فقط؛ المحتوى نفسه مرسوم في الصفحة)
const ALL_TEXT = (root) => `(() => { const ps = [...document.querySelectorAll('[role=tabpanel][hidden]')]; ps.forEach((p) => (p.hidden = false)); const t = ${root}.innerText; ps.forEach((p) => (p.hidden = true)); return t; })()`;

const click = async (t) => { await h(); const ok = await ev(`window.__click(${JSON.stringify(t)})`); if (!ok) throw new Error("زر غير موجود: " + t); };
const fill = async (selector, v) => { await h(); await ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error("no element: " + ${JSON.stringify(selector)} + " @ " + location.pathname); window.__reveal(el); window.__set(el, ${JSON.stringify(v)}); })()`); };

await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable"); await send("DOM.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
async function as(who, path) {
  await send("Network.clearBrowserCookies");
  await send("Network.setCookie", { name: "eng_session", value: sessions[who], url: BASE, httpOnly: true });
  if (path) await go(path);
}

/* ═════════ الإصلاحات الأمنية الحرجة: ملكية رقم الهاتف ═════════ */
const sessions = {};
const PW = process.env.E2E_USER_PASSWORD ?? "Test-pass-2026"; // كلمة مرور حسابات الاختبار التي ينشئها الاختبار نفسه
const SVC_PATH = "/services/architectural-design/multi-storey-house";
const mainText = () => ev(`(document.querySelector('main') || document.body).innerText`);
const submitForm = (sel, submitterSel) => ev(`document.querySelector(${JSON.stringify(sel)}).form.requestSubmit(${submitterSel ? `document.querySelector(${JSON.stringify(submitterSel)})` : ""})`);
const devCode = () => ev(`document.querySelector("[data-testid=dev-otp] strong")?.innerText || ""`);
const wrongOf = (c) => (c === "000000" ? "111111" : "000000");
const cookie = async () => (await send("Network.getCookies", { urls: [BASE] })).result.cookies.find((c) => c.name === "eng_session")?.value;

// نوافذ prompt/confirm في واجهة الإدارة
let promptAnswer = null;
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.method === "Page.javascriptDialogOpening") send("Page.handleJavaScriptDialog", { accept: promptAnswer !== null, promptText: promptAnswer ?? "" });
});

const pwLogin = async (phone, pw) => {
  await send("Network.clearBrowserCookies"); await go("/login");
  await fill("input[name=phone]", phone); await fill("input[name=password]", pw);
  await submitForm("input[name=phone]");
  await waitFor(`!location.pathname.startsWith("/login") || !!document.querySelector("[role=alert], input[name=code], input[name=confirm]") || ${ALL_TEXT("document.body")}.includes("تواصل مع")`, 15000);
  await sleep(1200);
  return ev("location.pathname");
};
const loginAdmin = async () => { await pwLogin(ADMIN_PHONE, ADMIN_PW); sessions.admin = await cookie(); };

try {
  /* 1) التسجيل: لا حساب قبل الرمز، والرمز الخاطئ مرفوض */
  const NEW = rnd();
  await send("Network.clearBrowserCookies"); await go("/register?type=customer");
  await fill("input[name=fullName]", "اختبار الأمان " + NEW.slice(-4)); await fill("input[name=phone]", NEW);
  await fill("select[name=governorate]", "بغداد"); await fill("input[name=password]", PW); await fill("input[name=confirm]", PW);
  await ev(`document.querySelector("input[name=acceptTerms]").click()`);
  await submitForm("input[name=fullName]");
  await waitFor(`!!document.querySelector("input[name=code]")`, 15000);
  const regCode = await devCode();
  check("التسجيل: خطوة رمز التحقق بعد البيانات", !!regCode && (await mainText()).includes("أرسلنا رمز تحقق"));
  check("التسجيل: لا جلسة قبل تأكيد الرمز", !(await cookie()));
  await fill("input[name=code]", wrongOf(regCode)); await submitForm("input[name=code]");
  await waitFor(`${ALL_TEXT("document.body")}.includes("الرمز غير صحيح")`, 10000);
  check("التسجيل: رمز خاطئ مرفوض ولا حساب", (await ev("location.pathname")) === "/register" && !(await cookie()));
  await fill("input[name=code]", regCode); await submitForm("input[name=code]");
  await waitFor(`!location.pathname.startsWith("/register")`, 15000); await sleep(1200);
  check("التسجيل: الرمز الصحيح ينشئ الحساب", !!(await cookie()), await ev("location.pathname"));
  await go("/account");
  check("الحساب الجديد موثّق الرقم", (await mainText()).includes("موثّق برمز تحقق"));
  await shot("sec-01-account-verified.png");

  /* 1ب) الرفع المباشر للملفات: ملف 6 ميغابايت (أكبر من حد 4.5MB لطلبات الخادم) */
  const BIG = join(OUT, "big-plan.pdf");
  writeFileSync(BIG, Buffer.concat([Buffer.from("%PDF-1.4" + String.fromCharCode(10)), Buffer.alloc(6 * 1024 * 1024, 0x20), Buffer.from(String.fromCharCode(10) + "%%EOF" + String.fromCharCode(10))]));
  const FAKE = join(OUT, "fake-plan.pdf");
  writeFileSync(FAKE, "this is not a pdf");
  await go(`${SVC_PATH}/request`);
  await fill("input[name=title]", "طلب اختبار الرفع المباشر");
  await fill("textarea[name=description]", "طلب اختبار لرفع ملف كبير مباشرة إلى التخزين برابط موقّع.");
  await fill("select[name=projectType]", "سكني"); await fill("input[name=area]", "200"); await fill("input[name=floors]", "2");
  await ev(`[...document.querySelectorAll("input[name=availablePlans]")].find(i => i.value === "لا يوجد")?.click()`);
  await fill("select[name=governorate]", "بغداد");
  await submitForm("input[name=title]");
  await waitFor(`location.pathname.startsWith("/my-requests/")`, 15000); await sleep(1200);
  const setFile = async (path) => { const r = await send("Runtime.evaluate", { expression: `document.querySelector("[data-testid=request-file]")`, returnByValue: false }); await send("DOM.setFileInputFiles", { files: [path], objectId: r.result.result.objectId }); };
  await setFile(BIG);
  await waitFor(`${ALL_TEXT("document.body")}.includes("big-plan.pdf")`, 60000); await sleep(800);
  check("رفع ملف 6 ميغابايت مباشرة إلى التخزين", (await mainText()).includes("big-plan.pdf"));
  const href = await ev(`document.querySelector("a[href^='/api/market/files/']")?.getAttribute("href")`);
  const got = await ev(`fetch(${JSON.stringify(href)}).then(r => r.ok ? r.blob() : null).then(b => b ? b.size : -1)`);
  check("التحميل يعيد الملف كاملاً لصاحبه", got === 6 * 1024 * 1024 + 16, got);
  await setFile(FAKE);
  await waitFor(`!!document.querySelector("[role=alert]")`, 15000);
  check("ملف بامتداد PDF ومحتوى مزيّف مرفوض بعد الرفع", (await mainText()).includes("لا يطابق صيغته") && (await ev(`document.querySelectorAll("a[href^='/api/market/files/']").length`)) === 1);
  await send("Network.clearBrowserCookies");
  const anon = await ev(`fetch(${JSON.stringify(href)}, { redirect: "manual" }).then(r => r.status)`);
  check("الملف الخاص غير متاح بدون دخول", anon === 401 || anon === 404, anon);

  /* 2) قائمة المستخدمين لدى الإدارة: حسابات قديمة وغير موثّقة */
  await loginAdmin(); await go("/admin/users");
  const readRows = () => ev(`[...document.querySelectorAll("main li")].map(li => ({ phone: li.querySelector("span[dir=ltr]")?.innerText.replace(/[^0-9]/g, ""), shown: li.querySelector("span[dir=ltr]")?.innerText, t: li.innerText, role: li.querySelector("select")?.value, self: li.innerText.includes("(أنت)") }))`);
  const rows = await readRows();
  const real = (r) => /^07[0-9]{9}$/.test(r.phone || "");
  // البحث عن حساب بعينه برقمه (لا يعتمد على ترتيب القائمة أو حدّها)
  const findRow = async (phone) => { await go(`/admin/users?q=${phone.slice(1)}`); return (await readRows()).find((r) => r.phone === phone); };
  check("الإدارة ترى حالة توثيق الرقم لكل مستخدم", rows.some((r) => r.t.includes("الرقم موثّق")) && rows.some((r) => r.t.includes("الرقم غير موثّق")));
  const lr = await findRow(FIXTURES.legacy);
  const legacy = lr && real(lr) && lr.role === "client" && lr.t.includes("بلا كلمة مرور (النسخة السابقة)") && !lr.t.includes("موقوف") ? lr : null;
  check("الإدارة تجد الحساب القديم بالبحث ويظهر «بلا كلمة مرور»", !!legacy, lr?.t?.slice(0, 160));
  const unverified = [];
  for (const p of FIXTURES.unverified) {
    const r = await findRow(p);
    if (r && real(r) && r.role === "client" && !r.t.includes("بلا كلمة مرور") && r.t.includes("الرقم غير موثّق") && r.t.includes("حساب السوق: عميل") && !r.t.includes("موقوف")) unverified.push(r);
  }
  check("الإدارة تجد الحسابين غير الموثّقين بالبحث", unverified.length === FIXTURES.unverified.length, unverified.length);
  console.log("legacy:", legacy?.phone, "unverified candidates:", unverified.length);

  /* 3) الحساب القديم: معرفة الرقم لا تكفي لتعيين كلمة مرور */
  if (legacy) {
    const where = await pwLogin(legacy.phone, "Any-pass-2026");
    check("حساب قديم: يُطلب رمز يصل إلى الرقم", where === "/login" && (await ev(`!!document.querySelector("input[name=code]")`)), where);
    const lc = await devCode();
    await fill("input[name=password]", PW); await fill("input[name=confirm]", PW); await fill("input[name=code]", wrongOf(lc));
    await submitForm("input[name=confirm]", "button[value=setup]");
    await waitFor(`${ALL_TEXT("document.body")}.includes("الرمز غير صحيح")`, 10000);
    check("حساب قديم: رمز خاطئ لا يعيّن كلمة المرور", (await ev("location.pathname")) === "/login" && !(await cookie()));
    await submitForm("input[name=confirm]", "button[value=resend]");
    await waitFor(`${ALL_TEXT("document.body")}.includes("انتظر")`, 10000);
    check("حساب قديم: إعادة الإرسال الفورية مرفوضة (60 ثانية)", (await mainText()).includes("انتظر"));
    await fill("input[name=password]", PW); await fill("input[name=confirm]", PW); await fill("input[name=code]", lc);
    await submitForm("input[name=confirm]", "button[value=setup]");
    await waitFor(`!location.pathname.startsWith("/login")`, 15000); await sleep(1200);
    check("حساب قديم: بالرمز الصحيح تُعيَّن كلمة المرور ويدخل", !!(await cookie()), await ev("location.pathname"));
    await go("/account");
    check("حساب قديم: صار موثّق الرقم", (await mainText()).includes("موثّق برمز تحقق"));
    check("حساب قديم: الدخول بكلمة المرور الجديدة", (await pwLogin(legacy.phone, PW)) !== "/login");
  } else check("وُجد حساب قديم للاختبار", false);

  /* 4) مستخدم غير موثّق: لا نشر للطلبات قبل التوثيق */
  let U = null;
  for (const c of unverified.slice(0, 6)) { if ((await pwLogin(c.phone, PW)) !== "/login") { U = c.phone; sessions.U = await cookie(); break; } }
  if (U) {
    await go("/account");
    check("حسابي: يظهر أن الرقم غير موثّق مع رابط التوثيق", (await mainText()).includes("غير موثّق") && (await ev(`!!document.querySelector("a[href='/account/verify-phone']")`)));
    await go(`${SVC_PATH}/request`);
    await fill("input[name=title]", "طلب اختبار توثيق الرقم");
    await fill("textarea[name=description]", "طلب اختبار للتحقق من أن النشر يتطلب رقماً موثّقاً برمز تحقق.");
    await fill("select[name=projectType]", "سكني"); await fill("input[name=area]", "200"); await fill("input[name=floors]", "2");
    await ev(`[...document.querySelectorAll("input[name=availablePlans]")].find(i => i.value === "لا يوجد")?.click()`);
    await fill("select[name=governorate]", "بغداد");
    await submitForm("input[name=title]");
    await waitFor(`location.pathname.startsWith("/my-requests/")`, 15000); await sleep(1200);
    const req = await ev("location.pathname");
    await click("إرسال الطلب");
    await waitFor(`${ALL_TEXT("document.body")}.includes("وثّق رقم هاتفك")`, 10000);
    check("غير موثّق: نشر الطلب مرفوض والمسودة محفوظة", (await mainText()).includes("وثّق رقم هاتفك") && (await mainText()).includes("مسودة"), req);

    await go(`/account/verify-phone?next=${encodeURIComponent(req)}`);
    await click("إرسال رمز التحقق");
    await waitFor(`!!document.querySelector("input[name=code]")`, 10000);
    const vc = await devCode();
    await fill("input[name=code]", wrongOf(vc)); await submitForm("input[name=code]", "button[value=verify]");
    await waitFor(`${ALL_TEXT("document.body")}.includes("الرمز غير صحيح")`, 10000);
    check("توثيق الرقم: رمز خاطئ مرفوض", (await mainText()).includes("الرمز غير صحيح"));
    await fill("input[name=code]", vc); await submitForm("input[name=code]", "button[value=verify]");
    await waitFor(`location.pathname === ${JSON.stringify(req)}`, 15000); await sleep(1200);
    check("توثيق الرقم: بالرمز الصحيح يعود إلى الطلب", (await ev("location.pathname")) === req);
    await click("إرسال الطلب"); await sleep(3000);
    const t = await mainText();
    check("بعد التوثيق: الطلب يُرسل", !t.includes("وثّق رقم هاتفك") && !t.includes("لم يُرسل بعد"), t.slice(0, 200));
    await go("/account");
    check("حسابي: الرقم موثّق بعد التوثيق", (await mainText()).includes("موثّق برمز تحقق"));
  } else check("وُجد مستخدم غير موثّق بكلمة مرور معروفة للاختبار", false);

  /* 5) التوثيق اليدوي من الإدارة (مسار الاسترداد) */
  const target = unverified.find((r) => r.phone !== U);
  if (target) {
    await as("admin", `/admin/users?q=${target.phone.slice(1)}`);
    const btnSel = (phone) => `[...document.querySelectorAll("main li")].find(li => li.querySelector("span[dir=ltr]")?.innerText.replace(/[^0-9]/g, "") === ${JSON.stringify(phone)})?.querySelector("button[type=button]:not([disabled])") && [...[...document.querySelectorAll("main li")].find(li => li.querySelector("span[dir=ltr]")?.innerText.replace(/[^0-9]/g, "") === ${JSON.stringify(phone)}).querySelectorAll("button")].find(b => b.textContent.includes("توثيق يدوي"))`;
    promptAnswer = "قصير";
    await ev(`(${btnSel(target.phone)}).click()`);
    await waitFor(`${ALL_TEXT("document.body")}.includes("10 أحرف على الأقل")`, 10000);
    check("التوثيق اليدوي: السبب إلزامي", (await mainText()).includes("10 أحرف على الأقل"));
    promptAnswer = "اتصال بالرقم المسجّل نفسه ومطابقة الاسم والهوية — اختبار آلي";
    await ev(`(${btnSel(target.phone)}).click()`);
    await sleep(3000); await go(`/admin/users?q=${target.phone.slice(1)}`);
    const after = await ev(`[...document.querySelectorAll("main li")].find(li => li.querySelector("span[dir=ltr]")?.innerText.replace(/[^0-9]/g, "") === ${JSON.stringify(target.phone)})?.innerText || ""`);
    check("التوثيق اليدوي: الرقم صار موثّقاً", after.includes("الرقم موثّق"));
    promptAnswer = null;
    // غير الإدارة (زائر ومستخدم عادي): لا بيانات مستخدمين في HTML ولا في البث (RSC). الرقم المكتوب في رابط البحث نفسه يُعاد في حالة الموجّه، لذلك نبحث عن بيانات لا تأتي من الرابط: الاسم، والرقم بصيغته المخزّنة، وزر الإدارة
    const userMarkers = [`عميل غير موثّق ${FIXTURES.unverified.indexOf(target.phone) + 1} لاختبار الأمان`, `${target.phone.slice(0, 4)} ${target.phone.slice(4, 7)} ${target.phone.slice(7)}`, "+964" + target.phone.slice(1), "توثيق يدوي", "بلا كلمة مرور (النسخة السابقة)"];
    const rscOf = async (url, hdrs) => { for (let i = 0; i < 3; i++) { const r = await fetch(url, { headers: { ...hdrs, RSC: "1" }, redirect: "manual" }); const loc = r.headers.get("location"); if (r.status >= 300 && r.status < 400 && loc?.includes("_rsc")) { url = new URL(loc, BASE).href; continue; } return r.text(); } return ""; };
    const leakFound = [];
    for (const [who, ck] of [["زائر", null], ["مستخدم عادي", sessions.U]]) {
      const hdrs = ck ? { Cookie: `eng_session=${ck}` } : {};
      for (const url of [`${BASE}/admin/users?q=${target.phone.slice(1)}`, `${BASE}/admin/users`]) {
        const html = await fetch(url, { headers: hdrs, redirect: "manual" }).then((r) => r.text());
        const rsc = await rscOf(url, hdrs);
        for (const m of userMarkers) if (m && (html.includes(m) || rsc.includes(m))) leakFound.push([who, url.slice(BASE.length), m]);
      }
    }
    // ضابط: الإدارة نفسها ترى هذه البيانات (العلامات صالحة للكشف)
    const adminView = await fetch(`${BASE}/admin/users?q=${target.phone.slice(1)}`, { headers: { Cookie: `eng_session=${sessions.admin}` } }).then((r) => r.text());
    check("ضابط: علامات الكشف تظهر للإدارة", userMarkers.slice(0, 2).every((m) => adminView.includes(m)), userMarkers);
    check("غير الإدارة لا يتلقى بيانات المستخدمين في الصفحة ولا في البث", leakFound.length === 0, leakFound);
  } else check("وُجد مستخدم ثانٍ غير موثّق للتوثيق اليدوي", false);

  /* 6) API: لا تسجيل بلا رمز */
  const P = rnd();
  const noCode = await fetch(`${BASE}/api/v1/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: P, password: PW, fullName: "اختبار API", accountType: "customer", governorate: "بغداد", acceptTerms: true }) });
  check("API: التسجيل بلا رمز مرفوض", noCode.status >= 400 && noCode.status < 500, noCode.status);
  const otp = await (await fetch(`${BASE}/api/v1/auth/otp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: P, purpose: "register" }) })).json();
  const again = await fetch(`${BASE}/api/v1/auth/otp`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: P, purpose: "register" }) });
  check("API: طلب رمز ثانٍ فوراً → 429", again.status === 429);
  const reg = await fetch(`${BASE}/api/v1/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: P, code: otp.data?.devCode, password: PW, fullName: "اختبار API", accountType: "customer", governorate: "بغداد", acceptTerms: true }) });
  check("API: التسجيل بالرمز الصحيح → 201 وتوكن", reg.status === 201 && !!(await reg.json()).data?.token);
  const reuse = await fetch(`${BASE}/api/v1/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: P, code: otp.data?.devCode, password: PW, fullName: "x", accountType: "customer", governorate: "بغداد", acceptTerms: true }) });
  check("API: لا تسجيل ثانٍ بالرقم نفسه", reuse.status >= 400);
} catch (e) {
  check("بلا أخطاء غير متوقعة", false, String(e.message ?? e).slice(0, 300));
  await shot("sec-error.png").catch(() => {});
}

check("لا أخطاء في الطرفية", consoleErrors.length === 0, consoleErrors.slice(0, 5));
writeFileSync(join(OUT, "sec-result.json"), JSON.stringify({ log, consoleErrors }, null, 2));
console.log(`\n${log.filter((l) => l.ok).length}/${log.length} passed`);
ws.close(); stopBrowser();
process.exit(0);
