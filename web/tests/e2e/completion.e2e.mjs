// المرحلة 4 — الجزء الثالث: التسليم النهائي، قبول العميل، الإكمال، التقييمات، النزاعات والشكاوى، واطلاع الإدارة الاستثنائي.
// يُكمل من حيث انتهى workspace.e2e.mjs على الطلب نفسه (يقرأ ws-state.json من مجلد نتائجه)، عبر Edge (CDP) واستدعاء الإجراءات مباشرة للرفض والتزامن.
// الحالات المغلقة تُبلغ هنا من الواجهة عبر المسار الحقيقي: فتح نزاع (disputed) ثم الإكمال بقبول العميل (completed).
// يُشغَّل على نسخة معزولة من قاعدة التطوير (انظر tests/README.md):
//   E2E_ADMIN_PASSWORD=<...> node tests/e2e/completion.e2e.mjs <مجلد-نتائج-workspace.e2e>
const ADMIN_PW = process.env.E2E_ADMIN_PASSWORD ?? (() => { throw new Error("اضبط E2E_ADMIN_PASSWORD"); })();
import { spawn } from "node:child_process";
import { assertPortFree, guardBrowser } from "../support/browser.mjs";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const OUT = resolve(process.argv[2]);
const st = JSON.parse(readFileSync(join(OUT, "ws-state.json"), "utf8"));
const WEB = process.env.E2E_WEB_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BASE = process.env.E2E_BASE ?? "http://localhost:3000";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PORT = 9343;
const rnd = () => "078" + String(Math.floor(1e7 + Math.random() * 8.9e7)).slice(0, 8);
const PDF = join(OUT, "final.pdf");
writeFileSync(PDF, "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
const EVID = join(OUT, "evidence.pdf");
writeFileSync(EVID, "%PDF-1.4\n% evidence\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");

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
// مهلة 30 ث: رسالة CDP تضيع أثناء تحويل الصفحة كانت تعلّق التشغيل كله
const send = (method, params = {}) => new Promise((r) => { const i = ++mid; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => { if (pending.delete(i)) r({ timeout: true }); }, 30000); });
const ev = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error("eval: " + r.result.exceptionDetails.exception?.description);
  return r.result?.result?.value;
};
const shot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }); writeFileSync(join(OUT, name), Buffer.from(r.result.data, "base64")); };
const waitFor = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(expr)) return true; } catch {} await sleep(200); } return false; };
const go = async (path) => { await send("Page.navigate", { url: BASE + path }); await sleep(400); await waitFor(`document.readyState === "complete"`); await sleep(1200); };
const log = []; const check = (name, ok, extra) => { log.push({ name, ok: !!ok, ...(extra && !ok ? { extra } : {}) }); console.log(ok ? "✓" : "✗", name, ok ? "" : JSON.stringify(extra ?? "").slice(0, 400)); };
const helpers = `
window.__set = (el, v) => { const proto = el.tagName==='SELECT'?HTMLSelectElement.prototype: el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto,'value').set.call(el, v); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); };
window.__btn = (t) => [...document.querySelectorAll('button,a,summary')].find(b => b.textContent.trim().includes(t) && !b.disabled);
// التبويبات: يُفتح تبويب العنصر قبل استخدامه كما يفعل المستخدم
window.__reveal = (el) => { const p = el && el.closest('[role=tabpanel][hidden]'); if (p) document.getElementById(p.getAttribute('aria-labelledby'))?.click(); return el; };
window.__click = (t) => { const b = window.__btn(t); if (!b) return false; window.__reveal(b); b.click(); return true; };
`;
const h = () => ev(helpers);
const click = async (t) => { await h(); const ok = await ev(`window.__click(${JSON.stringify(t)})`); if (!ok) throw new Error("زر غير موجود: " + t); };
const btnExists = async (t) => { await h(); return ev(`!!window.__btn(${JSON.stringify(t)})`); };
const fill = async (selector, v) => { await h(); await ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error("no element: " + ${JSON.stringify(selector)} + " @ " + location.pathname); window.__reveal(el); window.__set(el, ${JSON.stringify(v)}); })()`); };
const tick = (selector) => ev(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error("no element: " + ${JSON.stringify(selector)}); if (!el.checked) el.click(); return true; })()`);
// نص الصفحة بكل تبويباتها: تُظهر لوحات التبويبات المخفية لحظة القراءة ثم تُعاد كما كانت (التبويبات تنظيم عرض فقط؛ المحتوى نفسه مرسوم في الصفحة)
const ALL_TEXT = (root) => `(() => { const ps = [...document.querySelectorAll('[role=tabpanel][hidden]')]; ps.forEach((p) => (p.hidden = false)); const t = ${root}.innerText; ps.forEach((p) => (p.hidden = true)); return t; })()`;
const mainText = () => ev(ALL_TEXT("document.querySelector('main')"));
const setFileOn = async (selector, files) => {
  const r = await send("Runtime.evaluate", { expression: `document.querySelector(${JSON.stringify(selector)})`, returnByValue: false });
  if (!r.result?.result?.objectId) throw new Error("no file input: " + selector);
  await send("DOM.setFileInputFiles", { files, objectId: r.result.result.objectId });
  await sleep(800);
  await waitFor(`!document.querySelector('main .animate-spin')`, 20000);
  await sleep(600);
};

await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable"); await send("DOM.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });

const sessions = { ...st.sessions };
const cookieNow = async () => (await send("Network.getCookies", { urls: [BASE] })).result.cookies.find((c) => c.name === "eng_session")?.value;
async function as(who, path) {
  await send("Network.clearBrowserCookies");
  await send("Network.setCookie", { name: "eng_session", value: sessions[who], url: BASE, httpOnly: true });
  if (path) await go(path);
}
const submitForm = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).form.requestSubmit()`);
const PW = "Test-pass-2026";
async function register(phone, name) {
  await send("Network.clearBrowserCookies");
  await go(`/register?type=customer`);
  await fill("input[name=fullName]", name); await fill("input[name=phone]", phone);
  await fill("select[name=governorate]", "بغداد"); await fill("input[name=password]", PW); await fill("input[name=confirm]", PW);
  await ev(`document.querySelector("input[name=accountType][value=customer]")?.click()`);
  await ev(`document.querySelector("input[name=acceptTerms]").click()`);
  await submitForm("input[name=fullName]");
  await waitFor(`!!document.querySelector("[data-testid=dev-otp]") || !!document.querySelector("p.text-danger, [role=alert]")`, 15000);
  if (await ev(`!!document.querySelector("[data-testid=dev-otp]")`)) {
    await fill("input[name=code]", await ev(`document.querySelector("[data-testid=dev-otp] strong")?.innerText || ""`));
    await submitForm("input[name=code]");
  }
  await waitFor(`!location.pathname.startsWith("/register")`, 15000); await sleep(1500);
  return cookieNow();
}
async function loginAdmin() {
  await send("Network.clearBrowserCookies"); await go("/login");
  await fill("input[name=phone]", "07700000001");
  await ev(`document.querySelector("input[name=phone]").form.requestSubmit()`);
  await waitFor(`!!document.querySelector("input[name=password]")`, 8000);
  await fill("input[name=password]", ADMIN_PW);
  await ev(`document.querySelector("input[name=password]").form.requestSubmit()`);
  await waitFor(`location.pathname.startsWith('/admin')`, 15000); await sleep(1200);
  return cookieNow();
}

// استدعاء الإجراءات مباشرة (لاختبار الرفض في الخادم والتزامن)
const ACT = {};
const FILES = ["lib/actions/workspace.ts", "lib/actions/agreements.ts", "lib/actions/disputes-admin.ts"];
const actId = (name) => {
  if (!ACT[name]) {
    const man = JSON.parse(readFileSync(join(WEB, ".next", "dev", "server", "server-reference-manifest.json"), "utf8"));
    for (const [id, v] of Object.entries(man.node)) if (FILES.some((x) => (v.filename || "").replaceAll("\\", "/").endsWith(x))) ACT[v.exportedName] = id;
  }
  if (!ACT[name]) throw new Error("إجراء غير مسجّل بعد: " + name);
  return ACT[name];
};
const parse = (t) => {
  const line = t.split("\n").find((l) => l.startsWith("1:{"));
  try { return line ? JSON.parse(line.slice(2)) : { raw: t.slice(-300) }; } catch { return { raw: line }; }
};
const call = (who, path, name, args) =>
  fetch(BASE + path, { method: "POST", headers: { "Next-Action": actId(name), Accept: "text/x-component", Origin: BASE, Cookie: `eng_session=${sessions[who]}`, "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify([args]), redirect: "manual" }).then((r) => r.text()).then(parse);
const callFd = (who, path, name, fields) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append("_1_" + k, v);
  fd.append("0", JSON.stringify([{}, "$K1"]));
  return fetch(BASE + path, { method: "POST", headers: { "Next-Action": actId(name), Accept: "text/x-component", Origin: BASE, Cookie: `eng_session=${sessions[who]}` }, body: fd }).then((r) => r.text()).then(parse);
};

// قراءة البث (RSC) الحقيقي: Next يحوّل طلب RSC بلا _rsc إلى العنوان نفسه مع المعامل؛ نتبعه بالترويسات نفسها
const rscGet = async (path, hdrs) => {
  let url = BASE + path;
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { ...hdrs, RSC: "1" }, redirect: "manual" });
    const loc = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && loc && loc.includes("_rsc")) { url = new URL(loc, BASE).href; continue; }
    return { status: r.status, type: r.headers.get("content-type") ?? "", body: await r.text() };
  }
  throw new Error("RSC redirect loop: " + path);
};
const fetchAs = (who, path, opts = {}) => fetch(BASE + path, { headers: { Cookie: `eng_session=${sessions[who]}` }, redirect: "manual", ...opts });
const html = (who, path) => fetchAs(who, path).then((r) => r.text());
const err = (r, s) => r && r.ok === false && String(r.error).includes(s);
const refused = (r) => r && r.ok !== true;

const { reqId, wsId } = st;
const W = `/my-requests/${reqId}/workspace`;
const WSP = `/provider/requests/${reqId}/workspace`;
const AG = `/my-requests/${reqId}/agreement`;
const PAG = `/provider/requests/${reqId}/agreement`;
const STAGES = [["التصميم الأولي", 40], ["المخططات النهائية", 40], ["جدول الكميات", 20]];
const dataOf = (sel, attr) => ev(`[...document.querySelectorAll(${JSON.stringify(sel)})].map(e => e.dataset.${attr})`);
const stageInfo = () => ev(`[...document.querySelectorAll("main [data-stage-id]")].map(e => ({ id: e.dataset.stageId, status: e.querySelector("[data-testid=stage-status]")?.innerText.trim(), pending: e.querySelector("[data-submission-id][data-status=pending]")?.dataset.submissionId }))`);
// حالة الطلب كما يعرضها الخادم (data-request-status في مساحة العمل)
const reqStatus = async (who = "CUST") => ((await html(who, W)).match(/data-request-status="(\w+)"/) || [])[1];
let t;

try {
  // تهيئة: تجميع صفحات الإجراءات، حساب غريب، وجلسة الإدارة
  await html("CUST", W); await html("PM", WSP);
  const agHtml0 = await html("CUST", AG);
  const agId0 = (agHtml0.match(/name="agreementId" value="([0-9a-f-]{36})"/) || agHtml0.match(/agreementId[^0-9a-f]{1,20}([0-9a-f-]{36})/) || [])[1];
  sessions.OUTSIDER = await register(rnd(), "عميل غريب للاختبار");
  check("تهيئة: حساب غريب عن الطلب", !!sessions.OUTSIDER);
  sessions.ADMIN = await loginAdmin();
  check("تهيئة: جلسة الإدارة", !!sessions.ADMIN);
  await go("/admin/disputes");
  check("لوحة الإدارة: صفحة النزاعات تعمل", (await mainText()).includes("بيانات وصفية فقط"));

  /* ═════════ 1) قبل الإكمال: كل ما يتجاوز الشروط مرفوض ═════════ */
  await as("PM", WSP);
  t = await mainText();
  check("قسم التسليم النهائي يعرض موانع التسليم (مراحل غير معتمدة وطلبات مفتوحة)", t.includes("التسليم النهائي") && t.includes("مراحل لم يعتمدها العميل بعد") && t.includes("بانتظار ردك"));
  check("لا نموذج تسليم نهائي قبل استيفاء الشروط", !(await ev(`!!document.querySelector("[data-testid=final-delivery-form]")`)));
  let r = await call("PM", WSP, "submitFinalDelivery", { workspaceId: wsId, note: "تسليم نهائي مبكر قبل الاعتماد", fileIds: [], confirm: true });
  check("تسليم نهائي قبل اعتماد المراحل مرفوض", err(r, "أرفق ملفات") || err(r, "لا يمكن التسليم النهائي بعد"), r);
  r = await call("CUST", W, "submitFinalDelivery", { workspaceId: wsId, note: "العميل يحاول التسليم", fileIds: [], confirm: true });
  check("التسليم النهائي لمقدم الخدمة فقط", err(r, "لمقدم الخدمة فقط"), r);
  r = await call("PM", WSP, "decideFinalDelivery", { workspaceId: wsId, submissionId: "00000000-0000-0000-0000-000000000000", decision: "accept", confirm: true });
  check("قرار التسليم للعميل فقط", err(r, "للعميل فقط"), r);
  r = await call("CUST", W, "decideFinalDelivery", { workspaceId: wsId, submissionId: "00000000-0000-0000-0000-000000000000", decision: "accept", confirm: true });
  check("قبول تسليم غير موجود مرفوض", err(r, "التسليم غير موجود"), r);
  r = await call("CUST", W, "rateCounterparty", { workspaceId: wsId, rating: 5, comment: "قبل الإكمال" });
  check("التقييم قبل إكمال الطلب مرفوض", err(r, "بعد إكمال الطلب فقط"), r);
  r = await call("OUTSIDER", W, "openDispute", { workspaceId: wsId, kind: "dispute", category: "quality", description: "شخص غريب يحاول فتح نزاع على طلب لا يخصه إطلاقاً" });
  check("غير الأطراف لا يفتحون نزاعاً", err(r, "ليست لديك صلاحية"), r);
  r = await call("CUST", W, "openDispute", { workspaceId: wsId, kind: "dispute", category: "quality", description: "قصير" });
  check("نزاع بلا وصف كافٍ مرفوض", err(r, "30 حرفاً"), r);
  r = await call("CUST", W, "openDispute", { workspaceId: wsId, kind: "dispute", category: "hacking", description: "وصف طويل بما يكفي لاختبار رفض سبب غير موجود في القائمة" });
  check("سبب نزاع غير معروف مرفوض", err(r, "اختر سبب"), r);

  /* ═════════ 2) فتح نزاع من الواجهة مع دليل ═════════ */
  await as("CUST", W);
  await click("فتح نزاع أو تقديم شكوى");
  await tick("input[name=dispute-kind]");
  await fill("#dispute-category", "delay");
  await fill("#dispute-description", "تأخر تسليم المرحلة الثانية عن الموعد المتفق عليه بأسبوعين دون توضيح من المكتب.");
  await fill("#dispute-outcome", "تحديد موعد تسليم ملزم");
  await setFileOn("[data-testid=dispute-file]", [EVID]);
  check("رفع دليل للنزاع من الواجهة", (await mainText()).includes("evidence.pdf"));
  await click("فتح النزاع");
  await waitFor(`!!document.querySelector("[data-testid=ws-disputed]")`, 15000);
  t = await mainText();
  const disputeId = await ev(`document.querySelector("[data-dispute-id]")?.dataset.disputeId`);
  check("فُتح النزاع وجُمّد الطلب", !!disputeId && t.includes("الطلب مجمّد بسبب DS-"), t.slice(0, 300));
  check("الدليل مرتبط بالنزاع ويظهر للطرفين", await ev(`[...document.querySelectorAll("[data-dispute-id] a")].some(a => a.textContent.includes("evidence.pdf"))`));
  check("السجل الزمني: فُتح نزاع", (await ev(`document.querySelector("[data-testid=ws-timeline]").innerText`)).includes("فُتح نزاع"));
  check("حالة الطلب: نزاع", (await reqStatus()) === "disputed");
  await shot("p4c-01-dispute.png");
  const evidenceFile = await ev(`[...document.querySelectorAll('[data-testid=ws-files] [data-file-id]')].find(li => li.innerText.includes("evidence.pdf"))?.dataset.fileId`);

  // كل إجراء تنفيذ مرفوض أثناء النزاع
  const stagesNow = await stageInfo();
  const locked = {
    "تسليم مرحلة": await call("PM", WSP, "submitStage", { workspaceId: wsId, stageId: stagesNow[1].id, note: "تسليم أثناء النزاع", fileIds: [] }),
    "بدء مرحلة": await call("PM", WSP, "startStage", { workspaceId: wsId, stageId: stagesNow[2].id }),
    "فتح طلب": await call("CUST", W, "openWorkItem", { workspaceId: wsId, kind: "clarification", body: "سؤال أثناء النزاع" }),
    "رفع ملف عادي": await call("PM", WSP, "startWorkspaceUpload", { workspaceId: wsId, name: "a.pdf", size: 100 }),
    "تسليم نهائي": await call("PM", WSP, "submitFinalDelivery", { workspaceId: wsId, note: "تسليم نهائي أثناء النزاع", fileIds: [], confirm: true }),
  };
  for (const [k, v] of Object.entries(locked)) check(`${k} مرفوض أثناء النزاع`, err(v, "الطلب مغلق"), v);
  r = await callFd("CUST", W, "sendWorkspaceMessage", { workspaceId: wsId, body: "رسالة أثناء النزاع" });
  check("المحادثة مجمّدة أثناء النزاع", r.error?.includes("الطلب مغلق"), r);
  r = await callFd("CUST", AG, "proposeAgreementVersion", { agreementId: agId0 ?? "", baseVersion: "1", scope: "x", changeNote: "تعديل أثناء النزاع" });
  check("تعديل الاتفاق مرفوض أثناء النزاع", !!agId0 && String(r.errors?.form ?? "").includes("لا يمكن تعديل الاتفاق"), { agId0, r });
  r = await call("PM", WSP, "openDispute", { workspaceId: wsId, kind: "dispute", category: "scope", description: "نزاع ثانٍ على الطلب نفسه أثناء وجود نزاع مفتوح عليه" });
  check("لا يُفتح نزاع ثانٍ على طلب في نزاع", err(r, "يُفتح النزاع أثناء التنفيذ"), r);
  r = await call("CUST", W, "archiveWorkspaceFile", { workspaceId: wsId, fileId: evidenceFile });
  check("الدليل لا يُخفى ولا يُحذف", refused(r), r);
  r = await call("PM", WSP, "withdrawDispute", { disputeId });
  check("يسحب النزاع من فتحه فقط", err(r, "من فتحه فقط"), r);

  // إفادة مقدم الخدمة من الواجهة
  await as("PM", WSP);
  check("مقدم الخدمة يرى النزاع ووصفه", (await mainText()).includes("تأخر تسليم المرحلة الثانية"));
  await fill(`#statement-${disputeId}`, "التأخير بسبب طلبات تعديل متتالية من العميل على الواجهة، وموثقة في طلبات التعديل.");
  await click("إضافة الإفادة");
  await waitFor(`${ALL_TEXT("document.body")}.includes("طلبات تعديل متتالية")`, 15000);
  check("إفادة مقدم الخدمة محفوظة في النزاع", (await mainText()).includes("طلبات تعديل متتالية من العميل"));

  /* ═════════ 3) اطلاع الإدارة الاستثنائي ═════════ */
  const adminWs = await html("ADMIN", W);
  check("لا وصول اعتيادي للإدارة إلى مساحة العمل (صفحة غير موجودة بلا محتوى)", !adminWs.includes("data-workspace-id") && !adminWs.includes("تأخر تسليم المرحلة الثانية"));
  await as("ADMIN", "/admin/disputes");
  t = await mainText();
  check("قائمة النزاعات تعرض النزاع ببيانات وصفية فقط", t.includes("DS-") && !t.includes("تأخر تسليم المرحلة الثانية"));
  await go(`/admin/disputes/${disputeId}`);
  t = await mainText();
  check("قبل تسجيل السبب: لا أدلة ولا وصف", (await ev(`!!document.querySelector("[data-testid=grant-form]")`)) && !t.includes("تأخر تسليم المرحلة الثانية") && !t.includes("evidence.pdf"));
  // الاستجابة الخام والبث (RSC) قبل تسجيل السبب: لا وصف ولا إفادات ولا أسماء ملفات ولا معرّفاتها
  const SECRET = ["تأخر تسليم المرحلة الثانية", "طلبات تعديل متتالية", "evidence.pdf", evidenceFile];
  const adminCookie = { Cookie: `eng_session=${sessions.ADMIN}` };
  const rscD = await rscGet(`/admin/disputes/${disputeId}`, adminCookie);
  const rscL = await rscGet("/admin/disputes", adminCookie);
  const raws = [
    await fetchAs("ADMIN", `/admin/disputes/${disputeId}`).then((x) => x.text()),
    rscD.body,
    await fetchAs("ADMIN", "/admin/disputes").then((x) => x.text()),
    rscL.body,
  ];
  check("البث (RSC) حقيقي: نوع text/x-component ويحمل بيانات الصفحة الوصفية (رقم النزاع ومعرّفه لنموذج تسجيل السبب)", rscD.type.includes("text/x-component") && rscD.body.includes("DS-") && rscD.body.includes(disputeId) && rscL.body.includes("DS-"), [rscD.status, rscD.type, rscD.body.length]);
  check("قبل تسجيل السبب: الاستجابة الخام والبث لا يحملان أي دليل", raws.every((b) => b.length > 500 && SECRET.every((m) => !b.includes(m))), raws.map((b) => [b.length, SECRET.filter((m) => b.includes(m))]));
  const dl0 = await fetchAs("ADMIN", `/api/admin/disputes/${disputeId}/files/${evidenceFile}`).then((x) => x.status);
  check("تنزيل الدليل قبل تسجيل السبب مرفوض", dl0 === 403, dl0);
  r = await call("ADMIN", `/admin/disputes/${disputeId}`, "grantDisputeAccess", { disputeId, reason: "مراجعة" });
  check("سبب اطلاع قصير مرفوض", err(r, "15 حرفاً"), r);
  r = await call("ADMIN", `/admin/disputes/${disputeId}`, "resolveDispute", { disputeId, resolution: "continue", note: "قرار دون اطلاع مسجّل على الأدلة" });
  check("لا قرار قبل تسجيل سبب الاطلاع", err(r, "سجّل سبب الاطلاع"), r);
  r = await call("CUST", `/admin/disputes/${disputeId}`, "grantDisputeAccess", { disputeId, reason: "عميل يحاول منح نفسه اطلاع الإدارة" });
  check("غير الإدارة لا يمنحون اطلاعاً", refused(r), r);
  await fill("#grant-reason", "مراجعة نزاع التأخير بناءً على طلب العميل المقدم اليوم");
  await click("تسجيل السبب وعرض الأدلة");
  await waitFor(`!!document.querySelector("[data-testid=dispute-evidence]")`, 15000);
  t = await mainText();
  check("بعد تسجيل السبب: الوصف والإفادات والأدلة والمراحل والمحادثة", t.includes("تأخر تسليم المرحلة الثانية") && t.includes("طلبات تعديل متتالية") && t.includes("evidence.pdf") && t.includes("المراحل والتسليمات") && t.includes("المحادثة"));
  check("الصفحة للقراءة فقط: لا أزرار حذف أو إخفاء أو تعديل للأدلة", !(await btnExists("إخفاء")) && !(await btnExists("حذف")) && !(await btnExists("تعديل")));
  const dl1 = await fetchAs("ADMIN", `/api/admin/disputes/${disputeId}/files/${evidenceFile}`).then((x) => x.status);
  check("تنزيل الدليل بعد تسجيل السبب", dl1 === 302, dl1);
  const dlX = await fetchAs("CUST", `/api/admin/disputes/${disputeId}/files/${evidenceFile}`).then((x) => x.status);
  check("مسار تنزيل الإدارة مرفوض لغير الإدارة", dlX === 404, dlX);
  await go(`/admin/disputes/${disputeId}`);
  const actions = await dataOf("[data-testid=access-log] [data-action]", "action");
  check("سجل الاطلاع: السبب والعرض والتنزيل مع هوية الموظف ووقته", actions.includes("grant") && actions.includes("view") && actions.includes("download") && (await mainText()).includes("مراجعة نزاع التأخير"), actions);
  r = await call("ADMIN", W, "archiveWorkspaceFile", { workspaceId: wsId, fileId: evidenceFile });
  check("الإدارة لا تملك إجراءات على الأدلة (إخفاء)", err(r, "ليست لديك صلاحية"), r);
  r = await call("ADMIN", W, "addDisputeStatement", { disputeId, body: "انتحال إفادة طرف" });
  check("الإدارة لا تكتب باسم أحد الطرفين", err(r, "ليست لديك صلاحية"), r);
  await fill("#admin-statement", "نراجع جدول التسليم وطلبات التعديل الموثقة، ونطلب من الطرفين عدم إضافة أعمال حتى صدور القرار.");
  await click("إرسال الإفادة");
  await waitFor(`${ALL_TEXT("document.body")}.includes("قيد مراجعة الإدارة")`, 15000);
  check("إفادة الإدارة تنقل النزاع إلى «قيد المراجعة»", (await ev(`document.querySelector("[data-testid=dispute-status]").innerText`)).includes("قيد مراجعة"));
  await shot("p4c-02-admin.png");
  r = await call("ADMIN", `/admin/disputes/${disputeId}`, "resolveDispute", { disputeId, resolution: "continue", note: "قصير" });
  check("قرار بلا مسوّغات مرفوض", err(r, "20 حرفاً"), r);
  r = await call("ADMIN", `/admin/disputes/${disputeId}`, "resolveDispute", { disputeId, resolution: "none", note: "قرار غير صالح لنوع النزاع ويجب أن يُرفض" });
  check("قرار غير صالح لنوع النزاع مرفوض", err(r, "غير صالح"), r);
  const note = "التأخير يعود جزئياً لطلبات التعديل؛ يستأنف العمل وتُسلَّم المرحلة الثانية خلال أسبوع.";
  const res2 = await Promise.all([1, 2].map(() => call("ADMIN", `/admin/disputes/${disputeId}`, "resolveDispute", { disputeId, resolution: "continue", note })));
  check("قراران متزامنان: يُسجَّل واحد فقط", res2.filter((x) => x.ok).length === 1 && res2.some((x) => err(x, "صدر قرار")), res2);
  await as("CUST", W);
  t = await mainText();
  check("بعد القرار: الطرفان يريان القرار ومسوّغاته، وعاد الطلب قيد التنفيذ", t.includes("استئناف العمل من حيث توقف") && t.includes("طلبات التعديل؛ يستأنف العمل") && !t.includes("الطلب مجمّد") && (await reqStatus()) === "in_progress");
  check("شفافية: الطرفان يريان من اطّلع من الإدارة ولماذا", await ev(`(() => { const d = document.querySelector("[data-testid=dispute-grants]"); return !!d && d.textContent.includes("مراجعة نزاع التأخير"); })()`));
  r = await call("CUST", W, "addDisputeStatement", { disputeId, body: "إفادة بعد القرار" });
  check("لا إفادات بعد إغلاق النزاع", err(r, "النزاع مغلق"), r);
  r = await call("CUST", W, "archiveWorkspaceFile", { workspaceId: wsId, fileId: evidenceFile });
  check("الدليل يبقى محفوظاً بعد القرار", refused(r), r);

  /* ═════════ 4) إكمال العمل: الطلبات المفتوحة والمراحل ═════════ */
  await as("PM", WSP);
  const openItems = await ev(`[...document.querySelectorAll("[data-item-id][data-status=open]")].map(e => e.dataset.itemId)`);
  for (const id of openItems) {
    const a = await call("PM", WSP, "answerWorkItem", { workspaceId: wsId, itemId: id, response: "نُفّذ التعديل في المخططات المحدثة." });
    const c = await call("CUST", W, "closeWorkItem", { workspaceId: wsId, itemId: id, decision: "accept" });
    if (!a.ok || !c.ok) check("إغلاق طلب مفتوح", false, { a, c });
  }
  check(`الرد على الطلبات المفتوحة وقبولها (${openItems.length})`, openItems.length >= 1);
  let si = await stageInfo();
  r = await call("PM", WSP, "submitStage", { workspaceId: wsId, stageId: si[1].id, note: "المخططات النهائية كاملة بعد التعديلات." });
  check("تسليم المرحلة الثانية بعد استئناف العمل", r.ok === true, r);
  await as("CUST", W); si = await stageInfo();
  r = await call("CUST", W, "decideSubmission", { workspaceId: wsId, submissionId: si[1].pending, decision: "approve" });
  check("اعتماد المرحلة الثانية", r.ok === true, r);
  r = await call("PM", WSP, "startStage", { workspaceId: wsId, stageId: si[2].id });
  const r2 = await call("PM", WSP, "submitStage", { workspaceId: wsId, stageId: si[2].id, note: "جدول الكميات النهائي." });
  check("بدء المرحلة الثالثة وتسليمها", r.ok === true && r2.ok === true, [r, r2]);
  await as("PM", WSP);
  check("لا تسليم نهائي ومرحلة بانتظار الاعتماد", (await mainText()).includes("مراحل لم يعتمدها العميل بعد: جدول الكميات"));
  await as("CUST", W); si = await stageInfo();
  r = await call("CUST", W, "decideSubmission", { workspaceId: wsId, submissionId: si[2].pending, decision: "approve" });
  check("اعتماد المرحلة الثالثة", r.ok === true, r);
  check("الإنجاز 100%", (await (await as("CUST", W), ev(`document.querySelector("[data-testid=ws-progress]").innerText`))).trim() === "100%");

  /* ═════════ 5) التسليم النهائي الرسمي وطلب التعديل وحدّه ═════════ */
  await as("PM", WSP);
  check("نموذج التسليم النهائي ظاهر بعد استيفاء الشروط", await ev(`!!document.querySelector("[data-testid=final-delivery-form]")`));
  r = await call("PM", WSP, "submitFinalDelivery", { workspaceId: wsId, note: "تسليم نهائي بلا ملفات", fileIds: [], confirm: true });
  check("التسليم النهائي بلا ملفات مرفوض (ليس مجرد رفع ولا مجرد رسالة)", err(r, "أرفق ملفات"), r);
  r = await call("PM", WSP, "submitFinalDelivery", { workspaceId: wsId, note: "تسليم نهائي بلا إقرار", fileIds: [], confirm: false });
  check("التسليم النهائي بلا إقرار مرفوض", err(r, "أكّد أن التسليم"), r);
  await fill("#final-note", "الحزمة النهائية: المخططات المعمارية كاملة والواجهات والمقاطع وجدول الكميات.");
  await setFileOn("[data-testid=final-file]", [PDF]);
  check("زر التسليم معطّل قبل الإقرار", !(await btnExists("التسليم النهائي للعميل")));
  await tick("[data-testid=final-confirm]");
  await click("التسليم النهائي للعميل");
  await waitFor(`!!document.querySelector("[data-final-id][data-status=pending]")`, 15000);
  const final1 = await ev(`document.querySelector("[data-final-id][data-status=pending]")?.dataset.finalId`);
  check("تسليم نهائي رسمي من الواجهة: الطلب بانتظار مراجعة العميل", !!final1 && (await reqStatus()) === "awaiting_client_review");
  check("السجل الزمني: سلّم مقدم الخدمة العمل نهائياً", (await ev(`document.querySelector("[data-testid=ws-timeline]").innerText`)).includes("سلّم مقدم الخدمة العمل نهائياً"));
  r = await call("PM", WSP, "submitFinalDelivery", { workspaceId: wsId, note: "تسليم نهائي ثانٍ مكرر", fileIds: [], confirm: true });
  check("لا تسليم نهائي ثانٍ أثناء المراجعة", err(r, "بانتظار مراجعة العميل") || err(r, "أرفق ملفات"), r);
  await as("CUST", W);
  check("العميل يرى لوحة القرار والمتبقي من التعديلات 0", (await ev(`!!document.querySelector("[data-testid=final-decision]")`)) && (await mainText()).includes("المتبقي من المشمول: 0"));
  r = await call("CUST", W, "decideFinalDelivery", { workspaceId: wsId, submissionId: final1, decision: "revise", note: "عدّل الواجهة الشمالية مرة أخرى." });
  check("طلب تعديل بعد استنفاد التعديلات المشمولة مرفوض", err(r, "استُنفدت التعديلات المشمولة"), r);
  r = await call("CUST", W, "decideFinalDelivery", { workspaceId: wsId, submissionId: final1, decision: "revise", note: "قصير" });
  check("طلب تعديل بلا سبب واضح مرفوض", err(r, "اشرح التعديلات") || err(r, "استُنفدت"), r);
  r = await call("CUST", W, "decideFinalDelivery", { workspaceId: wsId, submissionId: final1, decision: "accept" });
  check("القبول بلا تأكيد مرفوض", err(r, "أكّد أنك راجعت"), r);
  await go(W);
  check("التسليم ما زال بانتظار القرار بعد المحاولات المرفوضة", (await ev(`document.querySelector("[data-final-id]")?.dataset.status`)) === "pending");

  // تعديل إضافي باتفاق جديد يوافق عليه الطرفان (النسخة التالية ترفع عدد التعديلات)
  const agHtml = await html("CUST", AG);
  const agreementId = (agHtml.match(/name="agreementId" value="([0-9a-f-]{36})"/) || agHtml.match(/agreementId[^0-9a-f]{1,20}([0-9a-f-]{36})/) || [])[1];
  const curVersion = Number((agHtml.match(/name="baseVersion" value="(\d+)"/) || [])[1]);
  const prop = (who, path, revisions) => {
    const f = { agreementId, baseVersion: String(curVersion), scope: "تصميم معماري متكامل بإشراف مهندسين اثنين من المكتب، يشمل التصميم الداخلي المبدئي للصالة.", price: "4800000", durationDays: "45", deliverables: "مخططات الطوابق\nالواجهات\nمقاطع", revisionsIncluded: String(revisions), changeNote: "تعديل إضافي واحد على الواجهة باتفاق الطرفين" };
    STAGES.forEach(([title, pct], i) => { f[`m${i}_title`] = title; f[`m${i}_percent`] = String(pct); });
    return callFd(who, path, "proposeAgreementVersion", f);
  };
  const v = await prop("CUST", AG, 4);
  check("العميل يقترح نسخة جديدة ترفع التعديلات المشمولة إلى 4", !!agreementId && v.saved === curVersion + 1, { v, agreementId, curVersion });
  const hashOf = async (who, path) => { const s = await html(who, path); const i = s.indexOf("termsHash"); return i < 0 ? null : (s.slice(i, i + 200).match(/[0-9a-f]{64}/) || [null])[0]; };
  r = await call("CUST", AG, "approveAgreementVersion", { agreementId, version: v.saved, termsHash: await hashOf("CUST", AG), confirm: true });
  check("موافقة العميل وحدها", r.ok === true && !r.inForce, r);
  await go(W);
  check("قبل موافقة مقدم الخدمة: التعديل الإضافي غير متاح", (await mainText()).includes("المتبقي من المشمول: 0"));
  r = await call("PM", PAG, "approveAgreementVersion", { agreementId, version: v.saved, termsHash: await hashOf("PM", PAG), confirm: true });
  check("مدير المشروع لا يعتمد الاتفاق", refused(r), r);
  r = await call("COB", PAG, "approveAgreementVersion", { agreementId, version: v.saved, termsHash: await hashOf("COB", PAG), confirm: true });
  check("موافقة مقدم الخدمة: النسخة سارية", r.ok === true && r.inForce === true, r);

  // طلب التعديل من الواجهة مع السبب
  await go(W);
  check("المتبقي من التعديلات بعد الاتفاق الجديد 1", (await mainText()).includes("المتبقي من المشمول: 1"));
  await tick("input[name=final-mode]:not(:checked)");
  await fill("#final-decision-note", "عدّل لون الواجهة الشمالية إلى الحجر الفاتح.");
  await click("إرسال طلب التعديل");
  await waitFor(`document.querySelector("[data-final-id]")?.dataset.status === "rejected"`, 15000);
  await as("CUST", W);
  check("طلب التعديل مسجّل: الطلب «طُلب تعديل» والمتبقي 0", (await ev(`document.querySelector("[data-final-id]")?.dataset.status`)) === "rejected" && (await ev(`document.querySelector("[data-testid=changes-left]").innerText.trim()`)) === "0" && (await reqStatus()) === "revision_requested");
  r = await call("CUST", W, "decideFinalDelivery", { workspaceId: wsId, submissionId: final1, decision: "accept", confirm: true });
  check("لا قرار ثانٍ على تسليم سبق رفضه", err(r, "سبق اتخاذ قرار"), r);

  // تسليم نهائي ثانٍ ثم القبول من الواجهة
  await as("PM", WSP);
  await fill("#final-note", "الحزمة النهائية بعد تعديل لون الواجهة الشمالية.");
  await setFileOn("[data-testid=final-file]", [PDF]);
  await tick("[data-testid=final-confirm]");
  await click("التسليم النهائي للعميل");
  await waitFor(`!!document.querySelector("[data-final-id][data-status=pending]")`, 15000);
  const final2 = await ev(`document.querySelector("[data-final-id][data-status=pending]")?.dataset.finalId`);
  check("تسليم نهائي ثانٍ بعد التعديل", !!final2 && final2 !== final1);
  await as("CUST", W);
  check("زر القبول معطّل قبل التأكيد", !(await btnExists("قبول التسليم النهائي")));
  await tick("[data-testid=accept-confirm]");
  await fill("#final-decision-note", "عمل ممتاز، شكراً.");
  const rival = call("PM", WSP, "openDispute", { workspaceId: wsId, kind: "dispute", category: "scope", description: "اعتراض مقدم الخدمة في لحظة قبول العميل للتسليم النهائي (اختبار التزامن)" });
  await click("قبول التسليم النهائي");
  const dup = await rival;
  await waitFor(`!!document.querySelector("[data-testid=ws-completed]") || !!document.querySelector("[data-testid=ws-disputed]") || ${ALL_TEXT("document.body")}.includes("تغيّرت حالة الطلب") || ${ALL_TEXT("document.body")}.includes("سبق اتخاذ قرار")`, 15000);
  await sleep(800);
  const uiWon = await ev(`!!document.querySelector("[data-testid=ws-completed]")`);
  check("قبول من الواجهة ونزاع في اللحظة نفسها: ينجح أحدهما فقط", uiWon !== !!dup.ok, { uiWon, dup });
  if (dup.ok) {
    // فاز النزاع: يسحبه صاحبه فيعود الطلب بانتظار المراجعة، ثم يقبل العميل من الواجهة
    r = await call("PM", WSP, "withdrawDispute", { disputeId: dup.id });
    check("سحب النزاع يعيد الطلب إلى «بانتظار مراجعة العميل»", r.ok === true && (await reqStatus()) === "awaiting_client_review", r);
    await as("CUST", W);
    await tick("[data-testid=accept-confirm]");
    await click("قبول التسليم النهائي");
    await waitFor(`!!document.querySelector("[data-testid=ws-completed]")`, 15000);
  }
  t = await mainText();
  check("قبول العميل من الواجهة يكمل الطلب", t.includes("اكتمل الطلب") && (await reqStatus()) === "completed");
  const finals = await ev(`[...document.querySelectorAll("[data-final-id]")].map(e => e.dataset.status)`);
  check("تسليم واحد مقبول فقط", finals.filter((s) => s === "approved").length === 1, { finals });
  check("السجل الزمني: قبول التسليم واكتمال الطلب", ["قبل العميل التسليم النهائي", "اكتمل الطلب", "طلب العميل تعديلات على التسليم النهائي", "صدر قرار الإدارة", "إفادة من إدارة المنصة"].every((w) => t.includes(w)));
  await shot("p4c-03-completed.png");

  /* ═════════ 6) الطلب المكتمل: كل إجراء تنفيذ مرفوض ═════════ */
  si = await stageInfo();
  const after = {
    "فتح طلب توضيح": await call("CUST", W, "openWorkItem", { workspaceId: wsId, kind: "clarification", body: "سؤال بعد الإكمال" }),
    "تسليم نهائي": await call("PM", WSP, "submitFinalDelivery", { workspaceId: wsId, note: "تسليم بعد الإكمال", fileIds: [], confirm: true }),
    "طلب تعديل": await call("CUST", W, "decideFinalDelivery", { workspaceId: wsId, submissionId: final2, decision: "revise", note: "تعديل بعد الإكمال" }),
    "تسليم مرحلة": await call("PM", WSP, "submitStage", { workspaceId: wsId, stageId: si[2].id, note: "تسليم بعد الإكمال", fileIds: [] }),
    "رفع ملف عادي": await call("PM", WSP, "startWorkspaceUpload", { workspaceId: wsId, name: "a.pdf", size: 100 }),
  };
  for (const [k, v2] of Object.entries(after)) check(`${k} مرفوض بعد الإكمال`, err(v2, "الطلب مغلق"), v2);
  r = await callFd("PM", WSP, "sendWorkspaceMessage", { workspaceId: wsId, body: "رسالة بعد الإكمال" });
  check("المحادثة مغلقة بعد الإكمال", r.error?.includes("الطلب مغلق"), r);
  r = await call("CUST", W, "openDispute", { workspaceId: wsId, kind: "dispute", category: "quality", description: "نزاع بعد الإكمال يجب أن يُرفض لأن الطلب مكتمل بالفعل" });
  check("لا نزاع يجمّد طلباً مكتملاً (الشكوى فقط)", err(r, "يمكنك تقديم شكوى"), r);
  r = await prop("CUST", AG, 5);
  check("الاتفاق مقفل بعد الإكمال", String(r.errors?.form ?? "").includes("لا يمكن تعديل الاتفاق"), r);

  /* ═════════ 7) التقييمات ═════════ */
  await tick('input[name=rating][value="5"]');
  await fill("#rate-comment", "التزام ممتاز بالمواعيد بعد استئناف العمل.");
  await click("إرسال التقييم");
  await waitFor(`!!document.querySelector("[data-testid=my-rating]")`, 15000);
  check("العميل يقيّم مقدم الخدمة من الواجهة", (await ev(`document.querySelector("[data-testid=my-rating]")?.innerText`)) === "5 / 5");
  r = await call("CUST", W, "rateCounterparty", { workspaceId: wsId, rating: 1, comment: "تقييم مكرر" });
  check("تقييم مكرر مرفوض", err(r, "سبق تقييم"), r);
  for (const bad of [0, 6, 2.5, "abc"]) {
    r = await call("PM", WSP, "rateCounterparty", { workspaceId: wsId, rating: bad });
    check(`قيمة تقييم غير صالحة مرفوضة (${bad})`, err(r, "من 1 إلى 5"), r);
  }
  r = await call("OUTSIDER", W, "rateCounterparty", { workspaceId: wsId, rating: 1, comment: "تقييم وهمي" });
  check("تقييم وهمي من غير الأطراف مرفوض", err(r, "ليست لديك صلاحية"), r);
  r = await call("ADMIN", W, "rateCounterparty", { workspaceId: wsId, rating: 5 });
  check("الإدارة لا تقيّم", err(r, "ليست لديك صلاحية"), r);
  const rp = await Promise.all([call("PM", WSP, "rateCounterparty", { workspaceId: wsId, rating: 4, comment: "عميل متعاون" }), call("COB", WSP, "rateCounterparty", { workspaceId: wsId, rating: 2 })]);
  check("تقييمان متزامنان من مقدم الخدمة (المالك ومدير المشروع): يُقبل واحد", rp.filter((x) => x.ok).length === 1 && rp.some((x) => err(x, "سبق تقييم")), rp);
  await go(W);
  check("العميل يرى تقييم مقدم الخدمة له", (await mainText()).includes("قيّمك الطرف الآخر"));
  const provName = await ev(`(() => { const m = document.querySelector("main").innerText.match(/و(مكتب عرض ثانٍ \\d{4})/); return m ? m[1] : null; })()`);
  await go(`/companies?q=${encodeURIComponent(provName ?? "")}`);
  const coHref = await ev(`[...document.querySelectorAll("main a[href^='/companies/']")].map(a => a.getAttribute("href")).find(h => h.split("/").length === 3)`);
  if (coHref) await go(coHref);
  t = coHref ? await mainText() : "";
  check("الملف العام: متوسط التقييم وعدده والأعمال المكتملة", t.includes("5 من 5 (1 تقييم)") && !t.includes("أعمال مكتملة عبر المنصة\nلا يوجد بعد"), { provName, coHref, t: t.slice(0, 200) });
  check("الملف العام: رأي العميل بالاسم الأول فقط", t.includes("التزام ممتاز بالمواعيد") && !t.includes("عميل غريب"));

  /* ═════════ 8) شكوى بعد الإكمال وقرار الإدارة ═════════ */
  await as("PM", WSP);
  check("بعد الإكمال: الشكوى فقط (لا نزاع)", (await btnExists("تقديم شكوى")) && !(await btnExists("فتح نزاع أو تقديم شكوى")));
  await click("تقديم شكوى");
  await fill("#dispute-category", "conduct");
  await fill("#dispute-description", "العميل نشر ملاحظات مسيئة عن المكتب خارج المنصة بعد إكمال الطلب، ونطلب المراجعة.");
  await click("تقديم الشكوى");
  await waitFor(`!!document.querySelector("[data-dispute-id][data-kind=complaint]")`, 15000);
  const complaintId = await ev(`document.querySelector("[data-dispute-id][data-kind=complaint]")?.dataset.disputeId`);
  check("شكوى من الواجهة بعد الإكمال، والطلب يبقى مكتملاً", !!complaintId && (await reqStatus()) === "completed");
  r = await call("PM", WSP, "openDispute", { workspaceId: wsId, kind: "complaint", category: "other", description: "شكوى ثانية من الطرف نفسه أثناء وجود شكوى مفتوحة له" });
  check("شكوى ثانية مفتوحة من الطرف نفسه مرفوضة", err(r, "لديك شكوى مفتوحة"), r);
  await as("ADMIN", `/admin/disputes/${complaintId}`);
  check("الشكوى الجديدة تتطلب تسجيل سبب مستقل", await ev(`!!document.querySelector("[data-testid=grant-form]")`));
  await fill("#grant-reason", "مراجعة شكوى سلوك مقدمة من المكتب بعد الإكمال");
  await click("تسجيل السبب وعرض الأدلة");
  await waitFor(`!!document.querySelector("[data-testid=resolve-form]")`, 15000);
  r = await call("ADMIN", `/admin/disputes/${complaintId}`, "resolveDispute", { disputeId: complaintId, resolution: "cancel", note: "محاولة إلغاء طلب مكتمل عبر قرار شكوى" });
  check("قرار الشكوى لا يغيّر الطلب المكتمل (إلغاء مرفوض)", err(r, "غير صالح"), r);
  await tick("input[name=resolution][value=none]");
  await fill("#resolve-note", "ما نُشر خارج المنصة خارج نطاق اختصاصها؛ أُبلغ العميل بسياسة التواصل.");
  await click("إصدار القرار");
  await waitFor(`!document.querySelector("[data-testid=resolve-form]")`, 15000);
  check("قرار الشكوى صدر والطلب ما زال مكتملاً", (await ev(`document.querySelector("[data-testid=dispute-status]").innerText`)).includes("صدر القرار") && (await reqStatus()) === "completed");
  await as("PM", WSP);
  check("مقدم الخدمة يرى قرار الشكوى", (await mainText()).includes("أُغلقت الشكوى"));
  await as("PM", "/notifications");
  check("إشعار الطرفين بقرار الإدارة", (await mainText()).includes("صدر قرار الإدارة"));

  // الجوال
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await as("CUST", W);
  await shot("p4c-04-mobile.png");
  check("مساحة العمل المكتملة على الجوال: لا تمرير أفقي", await ev(`document.documentElement.scrollWidth <= window.innerWidth + 1`));
  await as("ADMIN", `/admin/disputes/${disputeId}`);
  check("صفحة نزاع الإدارة على الجوال: لا تمرير أفقي", await ev(`document.documentElement.scrollWidth <= window.innerWidth + 1`));
  await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  /* إشعار قديم بطلب لم يعد متاحاً لمقدم الخدمة: صفحة توضيح بدل 404 — ولمن لم يصله الإشعار يبقى 404 */
  {
    const get = (who, path) => html(who, path);
    // صفحة 404 فعلية: الصفحات المبثوثة تحمل رمز notFound في البث (نص «الصفحة غير موجودة» وحده موجود في بيانات RSC لكل صفحة كحدّ not-found، فلا يكفي)
    const isNotFound = (t) => t.includes("NEXT_HTTP_ERROR_FALLBACK;404") || />الصفحة غير موجودة<\/h1>/.test(t);
    const links = async (who) => [...new Set((await get(who, "/notifications")).match(/\/provider\/requests\/[0-9a-f-]{36}(?=["\\])/g) ?? [])];
    // 1) روابط إشعارات الطلب المكتمل (لمقدم عرض) تبقى صفحة الطلب نفسها
    const mine = await links("COB");
    const pages = await Promise.all(mine.map(async (l) => ({ l, t: await get("COB", l) })));
    check("روابط إشعارات مقدم الخدمة القائمة: لا صفحة «غير موجودة»", mine.length > 0 && pages.every((x) => !isNotFound(x.t)), { links: mine.length, notFound: pages.filter((x) => isNotFound(x.t)).map((x) => x.l) });

    // 2) طلب جديد يطابق الشركة (تُشعَر به بلا عرض) ثم يلغيه العميل
    const GONE_TITLE = "طلب للتحقق من صفحة الطلب الملغى " + rnd().slice(-4);
    await as("CUST", "/services/architectural-design/multi-storey-house/request");
    await fill("input[name=title]", GONE_TITLE);
    await fill("textarea[name=description]", "طلب اختبار: تصميم معماري لطابقين، يُلغى بعد إرساله للتحقق من صفحة «الطلب لم يعد متاحاً».");
    await fill("select[name=projectType]", "سكني");
    await fill("input[name=area]", "200 م² (10 × 20)");
    await fill("input[name=floors]", "2");
    await ev(`[...document.querySelectorAll("input[name=availablePlans]")].find(i => i.value === "لا يوجد").click()`);
    await fill("select[name=governorate]", "بغداد");
    await submitForm("input[name=title]");
    await waitFor(`location.pathname.startsWith("/my-requests/")`, 15000); await sleep(1500);
    const goneId = (await ev("location.pathname")).split("/")[2];
    await click("إرسال الطلب");
    const published = await waitFor(`${ALL_TEXT("document.body")}.includes("منشور ويستقبل العروض")`, 15000);
    check("طلب ثانٍ للعميل: أُرسل ونُشر", published && /^[0-9a-f-]{36}$/.test(goneId ?? ""), goneId);
    const target = `/provider/requests/${goneId}`;
    const notified = (await links("COB")).includes(target);
    const before = await get("COB", target);
    check("الشركة المطابقة أُشعرت بالطلب وتفتحه وهو مفتوح", notified && !isNotFound(before) && !before.includes('data-testid="request-gone"'), { notified });
    await sleep(800);
    await click("إلغاء الطلب"); await sleep(400);
    await fill("#cancel-reason", "إلغاء للاختبار");
    await click("تأكيد الإلغاء");
    await waitFor(`!${ALL_TEXT("document.body")}.includes("تأكيد الإلغاء")`, 15000); await sleep(1000);

    // 3) بعد الإلغاء: من وصله الإشعار يرى السبب، ومن لم يصله يبقى 404
    const after = await get("COB", target);
    check("بعد الإلغاء: صفحة «الطلب لم يعد متاحاً» بسبب الإلغاء ورابط الطلبات المتاحة", after.includes('data-testid="request-gone"') && after.includes('data-reason="cancelled"') && after.includes("/provider/requests?tab=new") && after.includes(GONE_TITLE) && !isNotFound(after), after.match(/data-reason="([a-z_]+)"/)?.[1] ?? (isNotFound(after) ? "404" : "؟"));
    const pmLinks = await links("PM");
    const r = await get("PM", target);
    check("عضو الشركة الذي لم يصله الإشعار: يبقى 404 (لا يُكشف وجود الطلب)", !pmLinks.includes(target) && isNotFound(r) && !r.includes('data-testid="request-gone"') && !r.includes(GONE_TITLE), { pmNotified: pmLinks.includes(target) });
  }
  writeFileSync(join(OUT, "completion-state.json"), JSON.stringify({ reqId, wsId, disputeId, complaintId, evidenceFile, sessions: { CUST: sessions.CUST, PM: sessions.PM, COB: sessions.COB, OUTSIDER: sessions.OUTSIDER, ADMIN: sessions.ADMIN } }));
} catch (e) {
  console.log("ERROR", e.message); await shot("p4c-error.png");
  check("بلا أخطاء غير متوقعة", false, e.message);
}

check("لا أخطاء في الطرفية", consoleErrors.length === 0, consoleErrors.slice(0, 5));
writeFileSync(join(OUT, "p4c-result.json"), JSON.stringify({ log, consoleErrors }, null, 2));
console.log(`\n${log.filter((l) => l.ok).length}/${log.length} ناجح`);
ws.close(); stopBrowser();
process.exit(0);
