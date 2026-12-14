// «حساب الكميات من المخطط» — المرحلة 1: الرفع، القراءة، الصفحات، اكتشاف المقياس، الصفحة الممسوحة، المعايرة اليدوية، القياس، الصلاحيات.
// المرحلة 2: الاستخراج التلقائي على مسقط PDF بقيم معروفة (tests/support/house-fixture.mjs) والرسم فوق المخطط والصلاحيات.
// يتطلب خادماً على قاعدة وتخزين معزولين (لا قاعدة التطوير) وحسابات support/seed-nav-fixtures.mts:
//   E2E_BASE=http://localhost:3100 node tests/e2e/quantities-plan.e2e.mjs <ملف-الحسابات.json> <مجلد-النتائج>
// الملفات المرفوعة تُولَّد هنا بقيم معروفة (tests/support/plan-fixtures.mjs).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import puppeteer from "puppeteer-core";
import { buildDxf, buildPdf, planPage } from "../support/plan-fixtures.mjs";
import { housePdfContent } from "../support/house-fixture.mjs";

const fx = JSON.parse(readFileSync(resolve(process.argv[2]), "utf8"));
const OUT = resolve(process.argv[3] ?? "e2e-quantities-plan");
mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_BASE ?? "http://localhost:3100";
if (/:3000\b/.test(BASE)) throw new Error("مرفوض: هذا خادم التطوير الأصلي. شغّل الاختبار على خادم معزول.");
const A = fx.accounts;
const log = [];
const check = (name, ok, extra) => {
  log.push({ name, ok: !!ok });
  console.log(ok ? "✓" : "✗", name, ok ? "" : JSON.stringify(extra ?? "").slice(0, 400));
};
const api = (who, path) => fetch(BASE + path, { headers: who ? { Cookie: `eng_session=${A[who].session}` } : {}, redirect: "manual" });

// ملفات الاختبار
const p1 = planPage(100, 100);
const pdfPath = join(OUT, "plan-3pages.pdf");
writeFileSync(pdfPath, buildPdf([p1, { content: "", image: true }, planPage(100, 50)]));
const housePath = join(OUT, "house.pdf");
writeFileSync(housePath, buildPdf([{ content: housePdfContent() }]));
const dxfPath = join(OUT, "plan-mm.dxf");
writeFileSync(dxfPath, buildDxf());

// بلا دخول
check("قراءة مخطط بلا دخول ⇐ 401", (await api(null, "/api/quantities/plans/00000000-0000-0000-0000-000000000000/drawing")).status === 401);
check("معرّف غير صالح ⇐ 404", (await api("CUST", "/api/quantities/plans/abc/drawing")).status === 404);

const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find(existsSync);
const browser = await puppeteer.launch({ executablePath: exe });
const errors = [];
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  await page.setViewport({ width: 1366, height: 900 });
  await page.setCookie({ name: "eng_session", value: A.CUST.session, url: BASE });

  async function upload(file) {
    await page.goto(BASE + "/quantities/plan", { waitUntil: "networkidle0", timeout: 240000 });
    const input = await page.$('input[type="file"]');
    await input.uploadFile(file);
    await page.waitForFunction(() => /\/quantities\/plan\/[0-9a-f-]{36}$/.test(location.pathname), { timeout: 120000 });
    await page.waitForSelector("#scale-title", { timeout: 240000 });
    await page.waitForFunction(() => !document.body.innerText.includes("جارٍ قراءة المخطط"), { timeout: 240000 });
    return page.url().split("/").pop();
  }
  const panel = () => page.$eval("#scale-title", (h) => h.closest("section").innerText);
  const canvasBox = () => page.$eval("canvas", (c) => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  /** تحويل نقطة رسم إلى نقطة شاشة بنفس معادلة «ملاءمة» العارض */
  async function screenOf(view, p) {
    const c = await canvasBox();
    const b = view.bbox;
    const bw = b.x1 - b.x0;
    const bh = b.y1 - b.y0;
    const s = Math.min(c.w / bw, c.h / bh) * 0.94;
    return { x: c.x + (c.w - bw * s) / 2 + (p.x - b.x0) * s, y: c.y + (c.h - bh * s) / 2 + (p.y - b.y0) * s };
  }
  const btn = (label) => page.evaluateHandle((l) => [...document.querySelectorAll("button")].find((b) => b.innerText.trim().includes(l)), label);

  // ── PDF متعدد الصفحات ──
  const planId = await upload(pdfPath);
  check("الرفع ينقل إلى صفحة العرض", /^[0-9a-f-]{36}$/.test(planId));
  let txt = await panel();
  check("الصفحة 1: المقياس من الأبعاد المكتوبة", txt.includes("من الأبعاد المكتوبة") && txt.includes("3 من 3"), txt);
  check("الصفحة 1: 1 م ≈ 28.35 نقطة (1:100)", /1 م = 28\.3[45]/.test(txt), txt);
  check("الصفحة 1: الطرق متفقة", txt.includes("الطرق متفقة"), txt);
  const pageBtns = await page.$$eval('button[aria-current], button', (bs) => bs.filter((b) => /^\d$/.test(b.innerText.trim())).map((b) => b.innerText.trim()));
  check("أزرار الصفحات الثلاث", pageBtns.join(",") === "1,2,3", pageBtns);
  await page.screenshot({ path: join(OUT, "p1-vector.png") });

  // القياس: ضلع المسقط السفلي (10 م) بالتصاق بنهايات الخط
  const view1 = await page.evaluate(async (id) => (await fetch(`/api/quantities/plans/${id}/drawing?page=1`)).json(), planId);
  const yb = 842 - p1.y0;
  const a = await screenOf(view1, { x: p1.x0, y: yb });
  const b = await screenOf(view1, { x: p1.x0 + p1.W, y: yb });
  await (await btn("قياس")).click();
  await page.mouse.click(a.x + 3, a.y + 2);
  await page.mouse.click(b.x - 3, b.y - 2);
  await new Promise((r) => setTimeout(r, 300));
  const measured = await page.$eval("#measures-title", (h) => h.closest("section").innerText).catch(() => "");
  check("قياس ضلع 10 م = 10.00 م (خطأ ≤ 1%)", /\b(9\.9\d|10(\.0\d)?) م/.test(measured), measured);
  await page.screenshot({ path: join(OUT, "p1-measure.png") });

  // الصفحة 2: ممسوحة
  await (await btn("2")).click();
  await page.waitForFunction(() => document.body.innerText.includes("ممسوحة"), { timeout: 120000 });
  txt = await panel();
  check("الصفحة 2 الممسوحة: زر الاستخراج معطّل", await page.$eval('[data-testid="extract-run"]', (b) => b.disabled));
  check("الصفحة 2: كشف الصفحة الممسوحة وطلب المعايرة", txt.includes("ممسوحة") && txt.includes("لا يوجد مقياس"), txt);
  const img = await page.evaluate(async (id) => { const r = await fetch(`/api/quantities/plans/${id}/image?page=2`); return { s: r.status, t: r.headers.get("content-type") }; }, planId);
  check("الصفحة 2: صورة الصفحة PNG", img.s === 200 && img.t === "image/png", img);
  // معايرة يدوية: نقطتان أفقيتان في منتصف اللوحة، 5 م
  await (await btn("معايرة يدوية")).click();
  const c = await canvasBox();
  await page.mouse.click(c.x + c.w * 0.3, c.y + c.h / 2);
  await page.mouse.click(c.x + c.w * 0.7, c.y + c.h / 2);
  await page.type("#cal-m", "٥");
  await (await btn("اعتماد المعايرة")).click();
  await new Promise((r) => setTimeout(r, 300));
  txt = await panel();
  check("الصفحة 2: المعايرة اليدوية بالأرقام العربية تُعتمد", txt.includes("معايرة يدوية بنقطتين") && txt.includes("5 م بين نقطتين"), txt);
  await page.screenshot({ path: join(OUT, "p2-scanned-calibrated.png") });
  await page.reload({ waitUntil: "networkidle0" });
  await (await btn("2")).click();
  await page.waitForFunction(() => document.body.innerText.includes("ممسوحة"), { timeout: 120000 });
  txt = await panel();
  check("المعايرة اليدوية تبقى بعد إعادة التحميل (في المتصفح)", txt.includes("معايرة يدوية بنقطتين"), txt);

  // الصفحة 3: مقياس مكتوب مخالف
  await (await btn("3")).click();
  await page.waitForFunction(() => document.body.innerText.includes("غير متفقة"), { timeout: 120000 });
  txt = await panel();
  check("الصفحة 3: تنبيه اختلاف الطرق (1:50 المكتوب مقابل الأبعاد)", txt.includes("غير متفقة") && txt.includes("من الأبعاد المكتوبة"), txt);
  await page.screenshot({ path: join(OUT, "p3-mismatch.png") });

  // الصلاحيات: مستخدم آخر لا يرى المخطط
  check("مستخدم آخر ⇐ 404 للمخطط", (await api("ENG", `/api/quantities/plans/${planId}/drawing`)).status === 404);
  check("مستخدم آخر ⇐ 404 لصورة الصفحة", (await api("ENG", `/api/quantities/plans/${planId}/image?page=2`)).status === 404);
  check("الإدارة ترى المخطط", (await api("ADMIN", `/api/quantities/plans/${planId}/drawing`)).status === 200);
  check("صفحة العرض لمستخدم آخر ⇐ غير موجود", (await (await api("ENG", `/quantities/plan/${planId}`)).text()).includes("404") || (await api("ENG", `/quantities/plan/${planId}`)).status === 404);

  // ── DXF ──
  await upload(dxfPath);
  txt = await panel();
  check("DXF: المقياس من الأبعاد بالمليمتر ويتفق مع وحدات الملف", txt.includes("بالمليمتر") && txt.includes("الطرق متفقة") && txt.includes("من وحدات ملف CAD"), txt);
  const layers = await page.$eval("#layers-title", (h) => h.closest("section").innerText);
  check("DXF: الطبقات WALLS وDIM", layers.includes("WALLS") && layers.includes("DIM"), layers);
  await page.screenshot({ path: join(OUT, "dxf.png") });

  // ── المرحلة 2: الاستخراج التلقائي ──
  const houseId = await upload(housePath);
  check("الاستخراج: بلا دخول ⇐ 401", (await api(null, `/api/quantities/plans/${houseId}/extract`)).status === 401);
  check("الاستخراج: مستخدم آخر ⇐ 404", (await api("ENG", `/api/quantities/plans/${houseId}/extract`)).status === 404);
  const adminEx = await api("ADMIN", `/api/quantities/plans/${houseId}/extract`);
  const adminJson = adminEx.status === 200 ? await adminEx.json() : null;
  check("الاستخراج: الإدارة ⇐ 200 بالمقياس المكتشف", adminJson?.stats?.walls === 6, adminJson?.stats ?? adminEx.status);
  await (await btn("استخراج الجدران والفتحات والغرف")).click();
  await page.waitForSelector('[data-testid="extract-stats"]', { timeout: 120000 });
  const stats = await page.$eval('[data-testid="extract-stats"]', (e) => e.innerText);
  check("الاستخراج: 6 جدران (4 خارجي، 2 داخلي)", stats.includes("6 (4 خارجي، 2 داخلي)"), stats);
  check("الاستخراج: أطوال المحاور 47.68 م", stats.includes("47.68 م"), stats);
  check("الاستخراج: السماكات 0.12 و0.24", stats.includes("0.12، 0.24"), stats);
  check("الاستخراج: البصمة 80 م² ومحيطها 36 م", stats.includes("80.00 م²") && stats.includes("36.00 م"), stats);
  const lines = stats.split("\n").map((x) => x.trim());
  const val = (label) => lines[lines.indexOf(label) + 1];
  check("الاستخراج: 3 أبواب، 3 شبابيك، فتحة، 3 غرف، عمود، درج", [val("الأبواب"), val("الشبابيك"), val("فتحات مفتوحة"), val("الغرف"), val("الأعمدة"), val("الدرج")].join(",") === "3,3,1,3,1,1", lines);
  const exPanel = await page.$eval("#extract-title", (h) => h.closest("section").innerText);
  check("الاستخراج: جدول الفتحات المقروء (D1 1.2 × 2.4)", exPanel.includes("جدول الفتحات المقروء") && /D1\s+1\.2\s+2\.4\s+1/.test(exPanel), exPanel.slice(-400));
  check("الاستخراج: الغرف بأسمائها ومساحاتها", exPanel.includes("LIVING — 35.34 م²") && exPanel.includes("BATH — 12.69 م² (رطب: حمام)") && exPanel.includes("BEDROOM — 22.09 م²"), exPanel);
  check("الاستخراج: تنبيه عرض W1 المخالف للجدول", exPanel.includes("يختلف عن جدول الفتحات"), exPanel);
  // اختيار عنصر من القائمة يعرض دليله
  await (await page.evaluateHandle(() => [...document.querySelectorAll("button[aria-pressed]")].find((b) => b.innerText.includes("فتحة")))).click();
  await new Promise((r) => setTimeout(r, 200));
  const ev = await page.$eval("#extract-title", (h) => h.closest("section").innerText);
  check("اختيار الفتحة بلا رمز: دليلها وثقتها المنخفضة", ev.includes("فجوة في الجدار دون رمز باب أو شباك") && ev.includes("الثقة 50%"), ev.slice(0, 900));
  await page.screenshot({ path: join(OUT, "extract-overlay.png") });
  // النقر على رقم عنصر في المخطط يختاره: نأخذ موقع ف1 من النتيجة
  const ex = await page.evaluate(async (id) => (await fetch(`/api/quantities/plans/${id}/extract`)).json(), houseId);
  const viewH = await page.evaluate(async (id) => (await fetch(`/api/quantities/plans/${id}/drawing?page=1`)).json(), houseId);
  const w1 = ex.model.walls.find((w) => w.id === ex.model.openings[0].wallId);
  const L = Math.hypot(w1.b.x - w1.a.x, w1.b.y - w1.a.y);
  const om = { x: w1.a.x + ((w1.b.x - w1.a.x) * ex.model.openings[0].at) / L, y: w1.a.y + ((w1.b.y - w1.a.y) * ex.model.openings[0].at) / L };
  await (await btn("تحريك")).click();
  const sp = await screenOf(viewH, { x: om.x / ex.mpu + ex.origin.x, y: om.y / ex.mpu + ex.origin.y });
  await page.mouse.click(sp.x, sp.y);
  await new Promise((r) => setTimeout(r, 200));
  const ev2 = await page.$eval("#extract-title", (h) => h.closest("section").innerText);
  check("النقر على «ف1» في المخطط يختاره", /ف1: شباك W1/.test(ev2), ev2.slice(0, 600));
  // إخفاء نوع عنصر
  await page.evaluate(() => [...document.querySelectorAll('input[aria-label^="إظهار"]')].forEach((c) => c.click()));
  await page.screenshot({ path: join(OUT, "extract-hidden.png") });

  // الجوال
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForFunction(() => !document.body.innerText.includes("جارٍ قراءة المخطط"), { timeout: 120000 });
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("الجوال: بلا تجاوز عرض", ov <= 0, ov);
  await page.screenshot({ path: join(OUT, "mobile.png") });
} finally {
  await browser.close();
}
check("بلا أخطاء JavaScript في المتصفح", errors.length === 0, errors);
const failed = log.filter((x) => !x.ok).length;
console.log(`\n${log.length - failed}/${log.length} ناجح`);
writeFileSync(join(OUT, "result.json"), JSON.stringify(log, null, 2));
process.exit(failed ? 1 : 0);
