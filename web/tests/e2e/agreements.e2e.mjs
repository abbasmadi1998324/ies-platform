// المرحلة 4 — الجزء 1 (الاتفاق) عبر المتصفح على خادم التطوير http://localhost:3000
// يشمل مسار المرحلة 3 حتى اختيار العرض ثم: إنشاء الاتفاق، الصلاحيات، الرفض، النسخ، موافقة الطرفين، PDF، التعديل بعد الاعتماد، اطلاع الإدارة، الجوال،
// والتزامن (موافقة الطرفين في اللحظة نفسها، وتكرار الموافقة) والموافقة من صفحة نسخة قديمة — باستدعاء الإجراءات مباشرة.
// الاستخدام (من مجلد web): E2E_STAFF_PASSWORD=<كلمة مرور الفريق في بيئة التطوير> node tests/e2e/agreements.e2e.mjs <مجلد-النتائج>
const STAFF_PW = process.env.E2E_STAFF_PASSWORD ?? (() => { throw new Error("اضبط E2E_STAFF_PASSWORD"); })();
// اختبار شامل للمسار عبر Edge (CDP): عميل → إدارة → مهندس → جودة → تسليم → اعتماد
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const OUT = join(process.cwd(), process.argv[2]);
const rnd = () => "078" + String(Math.floor(1e7 + Math.random() * 8.9e7)).slice(0, 8);
const CLIENT = rnd(), ENG = rnd(), OTHER = rnd();
const SERVICE = process.argv[3] ?? "design-review";
const BASE = "http://localhost:3000";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PORT = 9342;
mkdirSync(OUT, { recursive: true });
const PDF = join(OUT, "plan.pdf");
writeFileSync(PDF, "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");

const profile = mkdtempSync(join(tmpdir(), "edge-e2e-"));
const edge = spawn(EDGE, ["--headless=new", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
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
const text = () => ev(`document.body.innerText`);
const log = []; const check = (name, ok, extra) => { log.push({ name, ok: !!ok, ...(extra ? { extra } : {}) }); console.log(ok ? "✓" : "✗", name, extra ?? ""); };

// أدوات داخل الصفحة
const helpers = `
window.__set = (el, v) => { const proto = el.tagName==='SELECT'?HTMLSelectElement.prototype: el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto,'value').set.call(el, v); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); };
window.__btn = (t) => [...document.querySelectorAll('button,a')].find(b => b.textContent.trim().includes(t) && !b.disabled);
window.__click = (t) => { const b = window.__btn(t); if (!b) return false; b.click(); return true; };
`;
const h = () => ev(helpers);
const click = async (t) => { await h(); const ok = await ev(`window.__click(${JSON.stringify(t)})`); if (!ok) throw new Error("زر غير موجود: " + t); };
const fill = async (selector, v) => { await h(); await ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error("no element: " + ${JSON.stringify(selector)} + " @ " + location.pathname); window.__set(el, ${JSON.stringify(v)}); })()`); };

await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable"); await send("DOM.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });

const sessions = {}; let staffChecked = false;
async function as(phone, path) {
  await send("Network.clearBrowserCookies");
  await send("Network.setCookie", { name: "eng_session", value: sessions[phone], url: BASE, httpOnly: true });
  if (path) await go(path);
}
async function login(phone, next = "", name = null, gov = "البصرة") {
  // المرحلة 2: الدخول برقم الهاتف وكلمة المرور. حساب جديد → إنشاء حساب عميل. حساب قديم بلا كلمة مرور → تعيينها.
  const ADMIN = phone === "07700000001";
  const PW = ADMIN ? STAFF_PW : "Test-pass-2026";
  await send("Network.clearBrowserCookies");
  await go(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  await fill('input[name=phone]', phone);
  if (ADMIN && !staffChecked) {
    await fill("input[name=password]", "wrong-password");
    await ev(`document.querySelector("input[name=phone]").form.requestSubmit()`);
    await waitFor(`document.body.innerText.includes("كلمة المرور غير صحيحة")`, 8000);
    check("كلمة مرور فريق خاطئة مرفوضة", (await ev("location.pathname")) === "/login" && (await text()).includes("كلمة المرور غير صحيحة"));
    staffChecked = true;
    await fill('input[name=phone]', phone);
  }
  await fill("input[name=password]", PW);
  await ev(`document.querySelector("input[name=phone]").form.requestSubmit()`);
  await waitFor(`!location.pathname.startsWith("/login") || !!document.querySelector("input[name=confirm]") || !!document.querySelector("[role=alert]")`);
  if (await ev(`!!document.querySelector("input[name=confirm]")`)) {
    // حساب من النسخة السابقة: تعيين كلمة مرور
    await fill("input[name=password]", PW);
    await fill("input[name=confirm]", PW);
    await waitFor(`!!document.querySelector("[data-testid=dev-otp]")`, 15000);
    await fill("input[name=code]", await ev(`document.querySelector("[data-testid=dev-otp] strong")?.innerText || ""`));
    await ev(`document.querySelector("input[name=confirm]").form.requestSubmit(document.querySelector("button[value=setup]"))`);
  } else if ((await ev(`location.pathname.startsWith("/login") && document.body.innerText.includes("لا يوجد حساب")`))) {
    await go(`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`);
    await waitFor(`!!document.querySelector("input[name=fullName]")`);
    await fill("input[name=fullName]", name ?? "مستخدم اختبار");
    await fill("input[name=phone]", phone);
    await fill("select[name=governorate]", gov);
    await fill("input[name=password]", PW);
    await fill("input[name=confirm]", PW);
    await ev(`document.querySelector("input[name=acceptTerms]").click()`);
    await ev(`document.querySelector("input[name=fullName]").form.requestSubmit()`);
    // المرحلة الأمنية: رمز تحقق يصل إلى الرقم (في التطوير يظهر الرمز التجريبي على الشاشة)
    await waitFor(`!!document.querySelector("[data-testid=dev-otp]") || !!document.querySelector("[role=alert]")`, 15000);
    const __code = await ev(`document.querySelector("[data-testid=dev-otp] strong")?.innerText || ""`);
    await fill("input[name=code]", __code);
    await ev(`document.querySelector("input[name=code]").form.requestSubmit()`);
  }
  await waitFor(`!location.pathname.startsWith('/login') && !location.pathname.startsWith('/register')`);
  await sleep(1500);
  if ((await ev(`location.pathname`)) === "/welcome") {
    await waitFor(`!!document.querySelector('input[name=fullName]')`);
    await fill('input[name=fullName]', name ?? "مستخدم اختبار");
    await fill('select[name=governorate]', gov);
    await ev(`document.querySelector('input[name=fullName]').form.requestSubmit()`);
    await waitFor(`location.pathname !== '/welcome'`);
    await sleep(1500);
  }
  sessions[phone] = (await send("Network.getCookies", { urls: [BASE] })).result.cookies.find((c) => c.name === "eng_session")?.value;
  return ev(`location.pathname + location.search`);
}

const PNG = join(OUT, "photo.png");
writeFileSync(PNG, Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082", "hex"));
const setFilesIn = async (labelText, files) => {
  const r = await send("Runtime.evaluate", { expression: `(() => { const l = [...document.querySelectorAll('main label')].find(l => l.textContent.trim().startsWith(${JSON.stringify(labelText)})); return document.getElementById(l.htmlFor); })()`, returnByValue: false });
  await send("DOM.setFileInputFiles", { files, objectId: r.result.result.objectId });
  await sleep(600);
  await waitFor(`!document.querySelector('main .animate-spin')`, 20000);
};
const pickRadio = (t) => ev(`(() => { const b = [...document.querySelectorAll('main [role=radio]')].find(b => b.textContent.trim().startsWith(${JSON.stringify(t)})); b.click(); return !!b; })()`);
const pickCheck = (t) => ev(`[...document.querySelectorAll('main [role=checkbox]')].find(b => b.textContent.trim() === ${JSON.stringify(t)}).click()`);
const mainText = () => ev(`document.querySelector('main').innerText`);
const has = (t, words) => words.filter((w) => !t.includes(w));
const lacks = (t, words) => words.filter((w) => t.includes(w));
const loginAdmin = async () => {
  await send("Network.clearBrowserCookies"); await go("/login");
  await fill("input[name=phone]", "07700000001");
  await ev(`document.querySelector("input[name=phone]").form.requestSubmit()`);
  await waitFor(`!!document.querySelector("input[name=password]")`, 8000);
  await fill("input[name=password]", STAFF_PW);
  await ev(`document.querySelector("input[name=password]").form.requestSubmit()`);
  await waitFor(`location.pathname.startsWith('/admin')`, 15000); await sleep(1200);
};

const btnExists = async (t) => { await h(); return ev(`!!window.__btn(${JSON.stringify(t)})`); };
/* ═════════ المرحلة 3: الطلبات والعروض — طلب ← عرضان ← مقارنة ← اختيار ═════════ */
const PW = "Test-pass-2026";
const submitForm = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).form.requestSubmit()`);
const register = async (phone, name, type, gov = "بغداد", next = "") => {
  await go(`/register?type=${type}${next ? `&next=${encodeURIComponent(next)}` : ""}`);
  await fill("input[name=fullName]", name); await fill("input[name=phone]", phone);
  await fill("select[name=governorate]", gov); await fill("input[name=password]", PW); await fill("input[name=confirm]", PW);
  if (type) await ev(`document.querySelector("input[name=accountType][value=${type}]")?.click()`);
  await ev(`document.querySelector("input[name=acceptTerms]").click()`);
  await submitForm("input[name=fullName]");
  await waitFor(`!!document.querySelector("[data-testid=dev-otp]") || !!document.querySelector("p.text-danger, [role=alert]")`, 15000);
  if (await ev(`!!document.querySelector("[data-testid=dev-otp]")`)) {
    await fill("input[name=code]", await ev(`document.querySelector("[data-testid=dev-otp] strong")?.innerText || ""`));
    await submitForm("input[name=code]");
  }
  await waitFor(`!location.pathname.startsWith("/register") || !!document.querySelector("p.text-danger, [role=alert]")`, 15000);
  await sleep(1500);
  const p = await ev("location.pathname");
  if (p !== "/register") sessions[phone] = (await send("Network.getCookies", { urls: [BASE] })).result.cookies.find((c) => c.name === "eng_session")?.value;
  return p;
};
const saved = () => waitFor(`document.body.innerText.includes("تم الحفظ") || document.body.innerText.includes("تم حفظ")`, 12000);
const pickSvc = (name) => ev(`(() => { const l = [...document.querySelectorAll("main label")].find(l => l.textContent.trim().startsWith(${JSON.stringify(name)})); if (!l) return false; const i = l.querySelector("input"); if (!i.checked) i.click(); return true; })()`);
const uploadDoc = async () => {
  await go("/provider/verification");
  const r = await send("Runtime.evaluate", { expression: `document.querySelector("input[type=file]")`, returnByValue: false });
  await send("DOM.setFileInputFiles", { files: [PDF], objectId: r.result.result.objectId });
  await click("رفع");
  await waitFor(`document.body.innerText.includes("plan.pdf")`, 15000);
};
const SVC = "تصميم البيوت متعددة الطوابق";
const SVC_PATH = "/services/architectural-design/multi-storey-house";

async function setupEngineer(phone, name, gov, services) {
  await send("Network.clearBrowserCookies");
  await register(phone, name, "engineer", gov);
  await go("/provider/profile");
  await fill("input[name=title]", "مهندس معماري");
  await ev(`(() => { const s = document.querySelector("select[name=specialtyId]"); window.__set(s, s.options[1].value); })()`);
  await fill("select[name=governorate]", gov);
  await fill("textarea[name=bio]", "مهندس معماري بخبرة في تصميم البيوت السكنية متعددة الطوابق والواجهات الحديثة.");
  await submitForm("input[name=displayName]"); await saved();
  await go("/provider/services");
  for (const s of services) await pickSvc(s);
  await sleep(300); await click("حفظ الخدمات"); await saved();
  await uploadDoc();
  await go("/provider"); await click("إرسال الملف للمراجعة");
  await waitFor(`document.body.innerText.includes("بانتظار التحقق")`, 15000);
}
async function setupCompany(phone, owner, company, gov, services) {
  await send("Network.clearBrowserCookies");
  await register(phone, owner, "company", gov);
  await go("/provider/profile");
  await fill("input[name=name]", company); await fill("select[name=kind]", "office"); await fill("select[name=governorate]", gov);
  await fill("textarea[name=description]", "مكتب هندسي يقدم خدمات التصميم المعماري للمباني السكنية والتجارية في العراق.");
  await ev(`document.querySelector("input[name=specialtyIds]").click()`);
  await submitForm("input[name=name]");
  await waitFor(`location.pathname === "/provider"`, 15000); await sleep(1200);
  await go("/provider/services");
  for (const s of services) await pickSvc(s);
  await sleep(300); await click("حفظ الخدمات"); await saved();
  await uploadDoc();
  await go("/provider"); await click("إرسال الملف للمراجعة");
  await waitFor(`document.body.innerText.includes("بانتظار التحقق")`, 15000);
}
async function approve(name) {
  await loginAdmin();
  await go("/admin/providers");
  await ev(`[...document.querySelectorAll("main a")].find(a => a.textContent.includes(${JSON.stringify(name)})).click()`);
  await waitFor(`/^\\/admin\\/providers\\/(engineer|company)\\//.test(location.pathname)`); await sleep(1500);
  await fill("select#ps", "active");
  await click("حفظ القرار"); await waitFor(`document.body.innerText.includes("تم الحفظ")`, 10000); await sleep(800);
}

const ENGA = rnd(), COB = rnd(), ENGC = rnd(), CUST = rnd(), OTHERC = rnd();
const A_NAME = "م. عرض أول " + ENGA.slice(-4);
const B_NAME = "مكتب عرض ثانٍ " + COB.slice(-4);
const C_NAME = "م. غير مفعّل " + ENGC.slice(-4);
let reqId = null, reqUrl = null;

try {
  /* 0) تجهيز مقدمي الخدمة: مهندس (بغداد) وشركة (البصرة) مفعّلان، ومهندس ثالث بانتظار التحقق */
  await setupEngineer(ENGA, A_NAME, "بغداد", [SVC, "تصميم الواجهات المعمارية"]);
  await setupCompany(COB, "مالك " + COB.slice(-4), B_NAME, "البصرة", [SVC]);
  await setupEngineer(ENGC, C_NAME, "بغداد", [SVC, "تصميم الواجهات المعمارية"]);
  await approve(A_NAME);
  await approve(B_NAME);
  check("تجهيز: مقدما خدمة مفعّلان", true);

  /* 1) صفحة الخدمة: زر بدء الطلب يعمل */
  await send("Network.clearBrowserCookies");
  await go(SVC_PATH);
  check("صفحة الخدمة: زر «ابدأ الطلب»", await ev(`!!document.querySelector('a[href="${SVC_PATH}/request"]')`));
  check("صفحة الخدمة: لا نص «يُفعَّل في المرحلة القادمة» لاستقبال الطلبات", !(await mainText()).includes("استقبال الطلبات وعروض الأسعار من المهندسين والشركات عبر المنصة يُفعَّل"));

  /* 2) معالج الطلب كضيف */
  await go(`${SVC_PATH}/request`);
  let t = await mainText();
  check("نموذج الخدمة من قاعدة البيانات (حقول معمارية)", t.includes("عدد الطوابق") && t.includes("متطلبات التصميم") && t.includes("المخططات المتوفرة لديك"));
  await submitForm("input[name=title]"); await sleep(2500);
  t = await mainText();
  check("التحقق: الحقول المطلوبة", t.includes("اكتب عنواناً مختصراً") && t.includes("صف الطلب بوضوح") && t.includes("يرجى اختيار أحد الخيارات"));
  check("لم يُنشأ حساب ضيف قبل اجتياز التحقق", !(await send("Network.getCookies", { urls: [BASE] })).result.cookies.some((c) => c.name === "eng_session"));
  await fill("input[name=title]", "تصميم منزل طابقين على أرض 200 م²");
  await fill("textarea[name=description]", "أرض سكنية في حي المنصور، أحتاج تصميماً معمارياً كاملاً لطابقين مع واجهة حديثة وأربع غرف نوم.");
  await fill("select[name=projectType]", "سكني");
  await fill("input[name=area]", "200 م² (10 × 20)");
  await fill("input[name=floors]", "٢");
  await ev(`[...document.querySelectorAll("input[name=availablePlans]")].find(i => i.value === "لا يوجد").click()`);
  await fill("select[name=governorate]", "بغداد");
  await fill("input[name=budgetMin]", "1,500,000");
  await fill("input[name=budgetMax]", "500000");
  await submitForm("input[name=title]"); await sleep(2500);
  t = await mainText();
  check("التحقق: الحد الأعلى أقل من الأدنى", t.includes("الحد الأعلى أقل من الأدنى"));
  check("القيم المدخلة تبقى بعد الخطأ", (await ev(`document.querySelector("input[name=title]").value`)).includes("200"));
  await fill("input[name=budgetMax]", "3000000");
  await submitForm("input[name=title]");
  await waitFor(`location.pathname.startsWith("/my-requests/")`, 15000); await sleep(1500);
  reqUrl = await ev("location.pathname"); reqId = reqUrl.split("/")[2];
  t = await mainText();
  check("حفظ المسودة كضيف ← صفحة المسودة", t.includes("مسودة") && t.includes("لم يُرسل بعد"), reqUrl);
  check("الإجابات محفوظة ومعروضة", t.includes("سكني") && t.includes("200 م²") && t.includes("1,500,000 د.ع — 3,000,000 د.ع"));
  check("الأرقام العربية تُحوَّل (عدد الطوابق 2)", /عدد الطوابق\s*2/.test(t));

  // رفع ملف
  const fr = await send("Runtime.evaluate", { expression: `document.querySelector("[data-testid=request-file]")`, returnByValue: false });
  await send("DOM.setFileInputFiles", { files: [PNG, PDF], objectId: fr.result.result.objectId });
  await waitFor(`document.body.innerText.includes("plan.pdf") && document.body.innerText.includes("photo.png")`, 20000); await sleep(800);
  check("رفع ملفات الطلب (صورة + PDF)", (await mainText()).includes("الملفات (2)"));
  writeFileSync(join(OUT, "fake.pdf"), "not a pdf");
  const fr2 = await send("Runtime.evaluate", { expression: `document.querySelector("[data-testid=request-file]")`, returnByValue: false });
  await send("DOM.setFileInputFiles", { files: [join(OUT, "fake.pdf")], objectId: fr2.result.result.objectId });
  await waitFor(`!!document.querySelector("[role=alert]")`, 10000);
  check("ملف لا يطابق صيغته مرفوض", (await mainText()).includes("لا يطابق صيغته"));
  const fileHref = await ev(`document.querySelector("a[href^='/api/market/files/']").getAttribute("href")`);
  await shot("p3-01-draft.png");

  /* 3) الإرسال يتطلب حساباً: الضيف ← إنشاء حساب ← العودة للطلب نفسه */
  check("الضيف يُطلب منه إنشاء حساب للإرسال", (await mainText()).includes("إنشاء حساب وإرسال الطلب"));
  const landed = await register(CUST, "عميل المرحلة الثالثة", "customer", "بغداد", reqUrl);
  check("بعد التسجيل يعود إلى الطلب نفسه", landed === reqUrl, landed);
  t = await mainText();
  check("المسودة والملفات انتقلت إلى الحساب", t.includes("تصميم منزل طابقين") && t.includes("الملفات (2)"));
  await click("إرسال الطلب");
  await waitFor(`document.body.innerText.includes("منشور ويستقبل العروض")`, 15000); await sleep(800);
  t = await mainText();
  check("إرسال الطلب ← منشور ويستقبل العروض", t.includes("منشور ويستقبل العروض") && t.includes("لم تصل عروض بعد"));
  check("لا تعديل ولا إزالة ملفات بعد الإرسال", !(await ev(`!!window.__btn && !!window.__btn("تعديل المسودة")`)) && !t.includes("إزالة"));

  /* 4) مقدم خدمة غير مفعّل لا يرى الطلب */
  await as(ENGC, "/provider/requests");
  t = await mainText();
  check("غير المفعّل: تنبيه وعدم ظهور الطلب", t.includes("حسابك لم يُفعَّل بعد") && !t.includes("تصميم منزل طابقين"));
  await go(`/provider/requests/${reqId}`);
  check("غير المفعّل: صفحة الطلب غير متاحة", !(await mainText()).includes("تقديم عرض"));
  check("غير المفعّل: ملف الطلب لا يُفتح", (await ev(`fetch(${JSON.stringify(fileHref)}, {redirect:"manual"}).then(r => r.status)`)) === 404);

  /* 5) العرض الأول: المهندس */
  await as(ENGA, "/notifications");
  check("المهندس المطابق تلقى إشعار الطلب الجديد", (await mainText()).includes("طلب جديد يطابق خدماتك"));
  await go("/provider/requests");
  t = await mainText();
  check("الطلب في «طلبات مطابقة جديدة»", t.includes("تصميم منزل طابقين"));
  await go(`/provider/requests/${reqId}`);
  t = await mainText();
  check("تفاصيل الطلب لمقدم الخدمة (الاسم الأول فقط)", t.includes("عميل ·") || t.includes("عميل\n"), t.match(/العميل\s*\n?.{0,30}/)?.[0]);
  check("لا يظهر هاتف العميل", !t.includes(CUST));
  check("مقدم الخدمة المطابق يفتح ملف الطلب", [302, 307, 0].includes(await ev(`fetch(${JSON.stringify(fileHref)}, {redirect:"manual"}).then(r => r.status)`)));
  await submitForm("input[name=price]"); await sleep(2500);
  t = await mainText();
  check("التحقق في العرض (سعر، مدة، وصف، مخرجات)", t.includes("أدخل السعر") && t.includes("أدخل المدة") && t.includes("صف العمل") && t.includes("اكتب المخرجات"));
  await fill("input[name=price]", "2,000,000");
  await fill("input[name=durationDays]", "21");
  await fill("textarea[name=description]", "تصميم معماري كامل للطابقين: توزيع فضاءات، واجهات، مقاطع، ومخطط موقع، مع جولتي تعديل.");
  await fill("textarea[name=deliverables]", "مخططات الطوابق 1:100\nالواجهات الأربع\nمقطعان\nمنظور ثلاثي الأبعاد للواجهة");
  await fill("input[name=deliveryFiles]", "PDF + DWG");
  await fill("input[name=revisionsIncluded]", "2");
  await fill("textarea[name=paymentTerms]", "50% عند الاتفاق و50% عند التسليم");
  await submitForm("input[name=price]");
  await waitFor(`document.body.innerText.includes("قُدّم العرض")`, 15000); await sleep(1000);
  check("تقديم العرض الأول", (await mainText()).includes("قُدّم العرض"));
  await go("/provider/requests?tab=proposals");
  check("العرض في «عروضي»", (await mainText()).includes("2,000,000 د.ع"));

  /* 6) العرض الثاني: الشركة (البصرة — الطلب عن بُعد فيصلها) */
  await as(COB, `/provider/requests`);
  check("الشركة المطابقة ترى الطلب", (await mainText()).includes("تصميم منزل طابقين"));
  await go(`/provider/requests/${reqId}`);
  await fill("input[name=price]", "1800000");
  await fill("input[name=durationDays]", "30");
  await fill("textarea[name=description]", "تصميم معماري متكامل بإشراف مهندسين اثنين من المكتب، يشمل التصميم الداخلي المبدئي للصالة.");
  await fill("textarea[name=deliverables]", "مخططات الطوابق\nالواجهات\nمقاطع");
  await fill("input[name=revisionsIncluded]", "3");
  await fill("textarea[name=exclusions]", "لا يشمل التصميم الإنشائي");
  await submitForm("input[name=price]");
  await waitFor(`document.body.innerText.includes("قُدّم العرض")`, 15000); await sleep(800);
  check("تقديم العرض الثاني", (await mainText()).includes("قُدّم العرض"));

  /* 7) العميل: عرضان + مقارنة */
  await as(CUST, "/notifications");
  check("العميل تلقى إشعارات العروض", (await mainText()).includes("عرض جديد على طلبك"));
  await go(reqUrl);
  t = await mainText();
  check("حالة الطلب: يستقبل عروضاً", t.includes("يستقبل عروضاً"));
  check("العروض (2) مع الاسمين", t.includes("العروض (2)") && t.includes(A_NAME) && t.includes(B_NAME));
  await go(`${reqUrl}/compare`);
  t = await mainText();
  check("المقارنة: كلا العرضين", t.includes(A_NAME) && t.includes(B_NAME) && t.includes("2,000,000 د.ع") && t.includes("1,800,000 د.ع"));
  check("المقارنة: إبراز الأقل سعراً", t.includes("1,800,000 د.ع (الأقل)"));
  check("المقارنة: ما لا يشمله العرض", t.includes("لا يشمل التصميم الإنشائي"));
  await shot("p3-02-compare.png");

  /* 8) سؤال على عرض المهندس، وطلب تعديل عرض الشركة */
  const links = await ev(`[...document.querySelectorAll("a[href*='/proposals/']")].map(a => a.getAttribute("href"))`);
  await go(links[0]);
  check("صفحة العرض: الشروط والملف المهني", (await mainText()).includes("50% عند الاتفاق") && (await ev(`!!document.querySelector("a[href^='/engineers/']")`)));
  await fill("textarea[name=body]", "هل يشمل العرض مخطط الحديقة الأمامية؟");
  await submitForm("textarea[name=body]");
  await waitFor(`document.body.innerText.includes("مخطط الحديقة")`, 10000);
  check("العميل يرسل سؤالاً", (await mainText()).includes("هل يشمل العرض مخطط الحديقة"));
  await go(links[1]);
  await click("طلب تعديل");
  await click("إرسال طلب التعديل"); await waitFor(`!!document.querySelector("[role=alert]")`, 8000);
  check("طلب التعديل بلا ملاحظة ممنوع", (await mainText()).includes("اكتب ما تريد تعديله"));
  await fill("textarea#decision-note", "نرجو تقليل المدة إلى 25 يوماً");
  await click("إرسال طلب التعديل");
  await waitFor(`document.body.innerText.includes("بانتظار النسخة المعدّلة")`, 10000);
  check("طلب تعديل العرض الثاني", (await mainText()).includes("طلبت تعديل العرض"));
  check("لا قبول للعرض أثناء انتظار التعديل", !(await btnExists("قبول العرض")));
  await go(reqUrl);
  check("حالة الطلب: قيد التفاوض", (await mainText()).includes("قيد التفاوض"));

  /* 9) الشركة تعدّل العرض ← النسخة 2 */
  await as(COB, `/provider/requests/${reqId}`);
  t = await mainText();
  check("الشركة ترى ملاحظة التعديل", t.includes("نرجو تقليل المدة"));
  check("النموذج معبأ بالعرض الحالي", (await ev(`document.querySelector("input[name=price]").value`)) === "1800000");
  await fill("input[name=durationDays]", "25");
  await submitForm("input[name=price]");
  await waitFor(`document.body.innerText.includes("حُفظت النسخة المعدلة")`, 15000); await sleep(800);
  check("حفظ النسخة المعدلة", (await mainText()).includes("النسخة 2"));

  /* 10) المهندس يرد على السؤال */
  await as(ENGA, `/provider/requests/${reqId}`);
  t = await mainText();
  check("المهندس يرى سؤال العميل", t.includes("هل يشمل العرض مخطط الحديقة"));
  await fill("textarea[name=body]", "نعم، يشمل مخطط الحديقة الأمامية.");
  await submitForm("textarea[name=body]");
  await waitFor(`document.body.innerText.includes("يشمل مخطط الحديقة الأمامية")`, 10000);
  check("المهندس يرد", (await mainText()).includes("يشمل مخطط الحديقة الأمامية"));

  /* 11) الخصوصية: عميل آخر */
  await send("Network.clearBrowserCookies");
  await register(OTHERC, "عميل آخر", "customer", "بغداد");
  await go(reqUrl);
  check("عميل آخر لا يرى الطلب", !(await mainText()).includes("تصميم منزل طابقين"));
  check("عميل آخر لا يفتح ملف الطلب", (await ev(`fetch(${JSON.stringify(fileHref)}, {redirect:"manual"}).then(r => r.status)`)) === 404);
  await send("Network.clearBrowserCookies");
  check("بدون دخول: ملف الطلب 401", (await ev(`fetch(${JSON.stringify(fileHref)}, {redirect:"manual"}).then(r => r.status)`)) === 401);

  /* 12) الاختيار: العميل يقبل عرض الشركة المعدّل */
  await as(CUST, links[1]);
  t = await mainText();
  check("العميل يرى النسخة 2 والنسخ السابقة", t.includes("النسخة 2") && t.includes("النسخ السابقة") && t.includes("25 يوماً"));
  await click("قبول العرض");
  await click("تأكيد قبول العرض");
  await waitFor(`document.body.innerText.includes("مقبول")`, 15000); await sleep(1000);
  await go(reqUrl);
  t = await mainText();
  check("بعد القبول: بانتظار الاتفاق", t.includes("بانتظار الاتفاق") && t.includes(`اخترت عرض ${B_NAME}`));
  check("العرض الآخر: لم يُختر", t.includes("لم يُختر"));
  check("رابط الاتفاق بعد الاختيار", t.includes("فتح الاتفاق"));
  check("لا إلغاء بعد الاختيار", !(await btnExists("إلغاء الطلب")));
  await shot("p3-03-selected.png");
  await go(links[0]);
  check("لا قرارات على العرض الآخر بعد الاختيار", !(await btnExists("قبول العرض")));

  /* 13) مقدمو الخدمة بعد القرار */
  await as(ENGA, "/notifications");
  check("المهندس أُبلغ باختيار عرض آخر", (await mainText()).includes("اختار العميل عرضاً آخر"));
  await go(`/provider/requests/${reqId}`);
  t = await mainText();
  check("المهندس: لا تعديل للعرض بعد القرار", t.includes("اختار العميل عرضاً آخر") && !(await ev(`!!document.querySelector("input[name=price]")`)));
  await as(COB, "/notifications");
  check("الشركة أُبلغت بقبول عرضها", (await mainText()).includes("قبل العميل عرضك"));

  /* ═════════ المرحلة 4 — الجزء 1: الاتفاق ═════════ */
  const AG = `/my-requests/${reqId}/agreement`;
  const PAG = `/provider/requests/${reqId}/agreement`;
  const openForm = () => ev(`(() => { const d = document.querySelector("main details"); if (d) d.open = true; return !!d; })()`);
  const approveAg = async (v) => {
    await click(`الموافقة على النسخة ${v}`);
    await waitFor(`!!document.querySelector("main input[type=checkbox]")`, 5000);
    check(`زر تأكيد الموافقة معطّل قبل الإقرار (النسخة ${v})`, await ev(`[...document.querySelectorAll("main button")].find(b => b.textContent.includes("تأكيد الموافقة")).disabled`));
    await ev(`document.querySelector("main input[type=checkbox]").click()`);
    await click("تأكيد الموافقة");
    await waitFor(`!document.querySelector("main .animate-spin") && !document.querySelector("main input[type=checkbox]")`, 20000);
    await sleep(1200);
  };

  // 1) صفحة الطلب تربط بالاتفاق، والاتفاق يُنشأ من العرض المختار
  await as(CUST, reqUrl);
  t = await mainText();
  check("صفحة الطلب: رابط فتح الاتفاق", t.includes("فتح الاتفاق") && !t.includes("تُفعَّل في المرحلة القادمة"));
  await go(AG);
  t = await mainText();
  check("الاتفاق أُنشئ من العرض المختار (النسخة 1)", t.includes("النسخة 1 — بانتظار موافقة الطرفين") && t.includes("أُنشئت من العرض المختار") && t.includes(B_NAME));
  check("النسخة 1 تحمل شروط العرض المعدّل (25 يوماً)", t.includes("25 يوماً"));
  check("الموافقتان فارغتان", (t.match(/لم يوافق بعد/g) ?? []).length === 2);
  check("العميل لا يرى عمولة المنصة", !t.includes("عمولة المنصة"));
  await shot("p4-01-agreement-v1.png");

  // 2) الصلاحيات
  await as(ENGA, PAG);
  check("مهندس لم يُختر عرضه لا يفتح الاتفاق", !(await mainText()).includes("اتفاق الطلب"));
  await as(OTHERC, AG);
  check("عميل آخر لا يفتح الاتفاق", !(await mainText()).includes("اتفاق الطلب"));
  await as(COB, AG);
  check("مقدم الخدمة لا يفتح الاتفاق من مسار العميل", !(await mainText()).includes("اتفاق الطلب"));

  // 3) مقدم الخدمة يرى الاتفاق ومستحقه ويرفض النسخة 1
  await as(COB, PAG);
  t = await mainText();
  check("مقدم الخدمة يرى الاتفاق والعمولة وصافي المستحق", t.includes("اتفاق الطلب") && t.includes("عمولة المنصة") && t.includes("صافي مستحقك"));
  await click("رفض النسخة");
  await click("تأكيد الرفض");
  await waitFor(`!!document.querySelector("main [role=alert]")`, 8000);
  check("الرفض بلا سبب ممنوع", (await mainText()).includes("اكتب سبب الرفض"));
  await fill("textarea#reject-reason", "نحتاج تقسيم العمل إلى مرحلتين وتعديل السعر");
  await click("تأكيد الرفض");
  await waitFor(`document.body.innerText.includes("رفضها مقدم الخدمة")`, 15000); await sleep(800);
  t = await mainText();
  check("النسخة 1 مرفوضة مع السبب", t.includes("رفضها مقدم الخدمة: نحتاج تقسيم العمل") && t.includes("لا توجد نسخة بانتظار الموافقة"));

  // 4) مقدم الخدمة يقترح النسخة 2 (تحقق المراحل أولاً)
  await openForm();
  await fill("#ag-price", "4800000");
  await fill("input[name=m0_title]", "التصميم الأولي"); await fill("input[name=m0_percent]", "40");
  await fill("input[name=m1_title]", "المخططات النهائية"); await fill("input[name=m1_percent]", "50");
  await fill("#ag-change", "تقسيم العمل إلى مرحلتين وتعديل السعر");
  await submitForm("#ag-price");
  await waitFor(`document.body.innerText.includes("مجموع نسب المراحل")`, 10000);
  check("مراحل لا يساوي مجموعها 100% مرفوضة", (await mainText()).includes("مجموع نسب المراحل يجب أن يكون 100%"));
  await fill("input[name=m1_percent]", "60");
  await submitForm("#ag-price");
  await waitFor(`document.body.innerText.includes("أُرسلت النسخة 2")`, 15000); await sleep(1000);
  await go(PAG);
  t = await mainText();
  check("النسخة 2 بانتظار الموافقة مع بيان التغيير", t.includes("النسخة 2 — بانتظار موافقة الطرفين") && t.includes("تغيّر عن النسخة 1") && t.includes("السعر") && t.includes("مراحل التنفيذ"));
  check("مبالغ المراحل محسوبة", t.includes("1,920,000") && t.includes("2,880,000"));

  // 5) العميل يوافق أولاً
  await as(CUST, "/notifications");
  check("العميل أُبلغ بالنسخة الجديدة", (await mainText()).includes("نسخة جديدة (2)"));
  await go(AG);
  await approveAg(2);
  t = await mainText();
  check("موافقة العميل مسجّلة", t.includes("سجّلت موافقتك على هذه النسخة") && t.includes("بانتظار موافقة مقدم الخدمة"));
  check("الاتفاق ليس سارياً بموافقة طرف واحد", !t.includes("سارية بموافقة الطرفين"));

  // 6) مقدم الخدمة يوافق ← سارية + PDF
  await as(COB, PAG);
  await approveAg(2);
  await waitFor(`document.body.innerText.includes("سارية بموافقة الطرفين")`, 30000); await sleep(1000);
  await go(PAG);
  t = await mainText();
  check("النسخة 2 سارية بموافقة الطرفين", t.includes("النسخة 2 سارية بموافقة الطرفين") && t.includes("بانتظار الدفع"));
  check("إعلان صادق: لا تحصيل أموال حالياً", t.includes("لا تُحصَّل أي مبالغ"));
  check("ملف PDF النهائي أُنشئ", t.includes("تنزيل الاتفاق النهائي PDF"));
  const pdfHref = await ev(`document.querySelector('main a[href*="/api/agreements/"]')?.getAttribute("href")`);
  const pdf = await ev(`fetch(${JSON.stringify(pdfHref)}).then(async r => [r.status, (await r.text()).slice(0, 5)])`);
  check("مقدم الخدمة ينزّل PDF صالحاً", pdf[0] === 200 && pdf[1] === "%PDF-", pdf);
  await shot("p4-02-in-force.png");
  await as(CUST, AG);
  const pdfC = await ev(`fetch(${JSON.stringify(pdfHref)}).then(async r => [r.status, (await r.text()).slice(0, 5)])`);
  check("العميل ينزّل PDF", pdfC[0] === 200 && pdfC[1] === "%PDF-", pdfC);
  await as(OTHERC, "/");
  check("عميل آخر لا ينزّل الملف", (await ev(`fetch(${JSON.stringify(pdfHref)}, {redirect:"manual"}).then(r => r.status)`)) === 404);
  await send("Network.clearBrowserCookies");
  check("بدون دخول: الملف 401", (await ev(`fetch(${JSON.stringify(pdfHref)}, {redirect:"manual"}).then(r => r.status)`)) === 401);

  // 7) تعديل بعد الاعتماد: العميل يقترح النسخة 3 والنسخة 2 تبقى سارية
  await as(CUST, AG);
  await openForm();
  await fill("#ag-duration", "30");
  await fill("#ag-change", "تمديد المدة إلى 30 يوماً بسبب إضافة مخطط الحديقة");
  await submitForm("#ag-duration");
  await waitFor(`document.body.innerText.includes("أُرسلت النسخة 3")`, 15000); await sleep(800);
  await go(AG);
  t = await mainText();
  check("بعد الاعتماد: النسخة 3 معلّقة والنسخة 2 تبقى سارية", t.includes("توجد نسخة معدّلة (3)") && t.includes("تبقى النسخة 2 سارية") && t.includes("النسخة السارية (2)"));
  check("حالة الطلب لا تتراجع بتعديل لاحق", t.includes("بانتظار الدفع"));
  // نفس النص مرة أخرى ممنوع
  await openForm();
  await fill("#ag-change", "إعادة إرسال النص نفسه");
  await submitForm("#ag-duration");
  await waitFor(`document.body.innerText.includes("لم تغيّر شيئاً")`, 10000);
  check("لا نسخة جديدة بلا تغيير", (await mainText()).includes("لم تغيّر شيئاً في النسخة الحالية"));
  await go(AG);
  await approveAg(3);
  await as(COB, PAG);
  await approveAg(3);
  await waitFor(`document.body.innerText.includes("النسخة 3 سارية")`, 30000);
  await go(PAG);
  t = await mainText();
  check("النسخة 3 سارية بموافقة الطرفين", t.includes("النسخة 3 سارية بموافقة الطرفين") && t.includes("النسخة السارية (3)"));
  check("النسخة 2 استُبدلت وتبقى محفوظة بملفها", t.includes("استُبدلت بنسخة أحدث") && (await ev(`document.querySelectorAll('main a[href*="/api/agreements/"][href*="v=2"]').length`)) >= 1);
  check("سجل الاتفاق يوثق الأحداث", ["أُنشئ الاتفاق من العرض المختار", "رفض النسخة", "اقتُرحت نسخة جديدة", "موافقة", "أصبحت النسخة سارية بموافقة الطرفين", "أُنشئ ملف PDF"].every((w) => t.includes(w)));
  await shot("p4-03-amended.png");

  // 8) الإدارة: اطلاع فقط
  await loginAdmin(); await go(AG);
  t = await mainText();
  check("الإدارة تطّلع على الاتفاق بلا أزرار تصرف", t.includes("اتفاق الطلب") && t.includes("تطّلع بصفتك من إدارة المنصة") && !(await btnExists("الموافقة على النسخة")) && !t.includes("فتح نموذج التعديل"));

  // 9) الجوال
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await as(CUST, AG);
  await shot("p4-04-mobile.png");
  check("الاتفاق على الجوال: لا تمرير أفقي", await ev(`document.documentElement.scrollWidth <= window.innerWidth + 1`));
  await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });

  /* 10) التزامن والصفحة القديمة — استدعاء الإجراءات مباشرة بجلستي الطرفين في اللحظة نفسها */
  {
    const { readFileSync } = await import("node:fs");
    const { dirname } = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const WEB = process.env.E2E_WEB_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..");
    const man = JSON.parse(readFileSync(join(WEB, ".next", "dev", "server", "server-reference-manifest.json"), "utf8"));
    const AID = {};
    for (const [id, v] of Object.entries(man.node)) if (v.filename === "lib/actions/agreements.ts") AID[v.exportedName] = id;
    const parse = (t) => {
      const line = t.split("\n").find((l) => l.startsWith("1:{"));
      try { return line ? JSON.parse(line.slice(2)) : { raw: t.slice(-200) }; } catch { return { raw: line }; }
    };
    const post = (phone, path, name, body, ct) =>
      fetch(BASE + path, { method: "POST", headers: { "Next-Action": AID[name], Accept: "text/x-component", Origin: BASE, Cookie: `eng_session=${sessions[phone]}`, ...(ct ? { "Content-Type": ct } : {}) }, body }).then((r) => r.text()).then(parse);
    const approveAs = (phone, path, args) => post(phone, path, "approveAgreementVersion", JSON.stringify([args]), "text/plain;charset=UTF-8");
    const proposeAs = (phone, path, agreementId, baseVersion, durationDays, note) => {
      const fd = new FormData();
      const f = { agreementId, baseVersion: String(baseVersion), scope: "تصميم معماري متكامل بإشراف مهندسين اثنين من المكتب، يشمل التصميم الداخلي المبدئي للصالة.", price: "4800000", durationDays: String(durationDays), deliverables: "مخططات الطوابق\nالواجهات\nمقاطع", revisionsIncluded: "3", m0_title: "التصميم الأولي", m0_percent: "40", m1_title: "المخططات النهائية", m1_percent: "60", changeNote: note };
      for (const [k, v] of Object.entries(f)) fd.append("_1_" + k, v);
      fd.append("0", JSON.stringify([{}, "$K1"]));
      return post(phone, path, "proposeAgreementVersion", fd);
    };
    const hashOnPage = () => ev(`(() => { const s = document.documentElement.innerHTML; const i = s.indexOf("termsHash"); return i < 0 ? null : (s.slice(i, i + 200).match(/[0-9a-f]{64}/) || [null])[0]; })()`);
    const countIn = (txt, s) => txt.split(s).length - 1;

    check("معرّفات إجراءات الاتفاق متاحة للاختبار", !!(AID.approveAgreementVersion && AID.proposeAgreementVersion));
    await as(CUST, AG);
    const agId = await ev(`document.querySelector("input[name=agreementId]")?.value`);

    // أ) موافقة الطرفين في اللحظة نفسها
    const p4 = await proposeAs(CUST, AG, agId, 3, 35, "اختبار تزامن: تمديد المدة إلى 35 يوماً");
    check("نسخة 4 (عبر الإجراء مباشرة)", p4.saved === 4, p4);
    await go(AG);
    const h4 = await hashOnPage();
    const [rc, rp] = await Promise.all([
      approveAs(CUST, AG, { agreementId: agId, version: 4, termsHash: h4, confirm: true }),
      approveAs(COB, PAG, { agreementId: agId, version: 4, termsHash: h4, confirm: true }),
    ]);
    check("موافقتان متزامنتان: كلتاهما مقبولة", rc.ok === true && rp.ok === true, { rc, rp });
    await sleep(1500);
    await go(AG);
    t = await mainText();
    check("بعد التزامن: النسخة 4 سارية", t.includes("النسخة 4 سارية بموافقة الطرفين"));
    check("السريان سُجّل مرة واحدة فقط", countIn(t, "أصبحت النسخة سارية بموافقة الطرفين — النسخة 4") === 1, countIn(t, "أصبحت النسخة سارية بموافقة الطرفين — النسخة 4"));
    check("ملف PDF أُنشئ مرة واحدة فقط", countIn(t, "أُنشئ ملف PDF — النسخة 4") === 1, countIn(t, "أُنشئ ملف PDF — النسخة 4"));
    check("موافقتا النسخة 4 مسجّلتان مرة لكل طرف", countIn(t, "موافقة — النسخة 4") === 2, countIn(t, "موافقة — النسخة 4"));

    // ب) الطرف نفسه يضغط الموافقة ثلاث مرات متزامنة
    const p5 = await proposeAs(CUST, AG, agId, 4, 40, "اختبار تكرار: تمديد المدة إلى 40 يوماً");
    check("نسخة 5", p5.saved === 5, p5);
    await go(AG);
    const h5 = await hashOnPage();
    const triple = await Promise.all([1, 2, 3].map(() => approveAs(CUST, AG, { agreementId: agId, version: 5, termsHash: h5, confirm: true })));
    check("ثلاث موافقات متزامنة من الطرف نفسه: تُقبل واحدة فقط", triple.filter((r) => r.ok).length === 1 && triple.filter((r) => !r.ok && String(r.error).includes("سبق أن سجّلت")).length === 2, triple);

    // ج) الموافقة من صفحة نسخة قديمة بعد صدور نسخة أحدث
    await as(COB, PAG);
    check("صفحة مقدم الخدمة مفتوحة على النسخة 5", await btnExists("الموافقة على النسخة 5"));
    const p6 = await proposeAs(CUST, AG, agId, 5, 45, "نسخة أحدث أثناء فتح الطرف الآخر للصفحة");
    check("صدرت النسخة 6 والصفحة ما زالت على 5", p6.saved === 6, p6);
    await click("الموافقة على النسخة 5");
    await waitFor(`!!document.querySelector("main input[type=checkbox]")`, 5000);
    await ev(`document.querySelector("main input[type=checkbox]").click()`);
    await click("تأكيد الموافقة");
    await waitFor(`document.body.innerText.includes("لم تعد بانتظار الموافقة")`, 15000);
    check("الموافقة من الصفحة القديمة مرفوضة برسالة واضحة", (await mainText()).includes("هذه النسخة لم تعد بانتظار الموافقة"));
    const wrongHash = await approveAs(COB, PAG, { agreementId: agId, version: 6, termsHash: h5, confirm: true });
    check("الموافقة على النسخة الحالية ببصمة نص قديم مرفوضة", !wrongHash.ok && String(wrongHash.error).includes("تغيّر نص النسخة"), wrongHash);
    const noConfirm = await approveAs(COB, PAG, { agreementId: agId, version: 6, termsHash: "x", confirm: false });
    check("الموافقة بلا إقرار مرفوضة", !noConfirm.ok && String(noConfirm.error).includes("أكّد"), noConfirm);
    await go(PAG);
    t = await mainText();
    check("بعدها: النسخة 6 بانتظار الطرفين والسارية ما زالت 4", t.includes("النسخة 6 — بانتظار موافقة الطرفين") && t.includes("النسخة السارية (4)") && (t.match(/لم يوافق بعد/g) ?? []).length === 2);
    check("لم تُسجَّل أي موافقة لمقدم الخدمة على 5 أو 6", countIn(t, "موافقة — النسخة 5") === 1 && countIn(t, "موافقة — النسخة 6") === 0);
    const otherProvider = await approveAs(ENGA, PAG, { agreementId: agId, version: 6, termsHash: h5, confirm: true });
    check("مقدم خدمة غير طرف لا يستطيع الموافقة عبر الإجراء", !otherProvider.ok && String(otherProvider.error).includes("ليست لديك صلاحية"), otherProvider);
  }
} catch (e) {
  console.log("ERROR", e.message); await shot("p4-error.png");
  check("بلا أخطاء غير متوقعة", false, e.message);
}

check("لا أخطاء في الطرفية", consoleErrors.length === 0, consoleErrors.slice(0, 5));
writeFileSync(join(OUT, "p4-result.json"), JSON.stringify({ log, consoleErrors, reqId }, null, 2));
console.log(`\n${log.filter((l) => l.ok).length}/${log.length} ناجح`);
ws.close(); edge.kill();
process.exit(0);
