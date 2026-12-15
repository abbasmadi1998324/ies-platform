// فحص الواجهة (التباين والتجاوب وإمكانية الوصول) بلا أي تعديل:  npm run audit:ui [-- --out=<مجلد> --widths=390,768,1366 --only=/admin]
//
// 1) بيئة معزولة نظيفة (scripts/lib/fresh-env.mjs): نسخة الشيفرة، قاعدة جديدة، حسابات جديدة، خادم 3100.
// 2) بيانات واقعية من الاختبارات الحالية: workspace ← completion (طلب، عروض، اتفاق، مساحة عمل، نزاع، تقييم) و quantities (مخطط).
// 3) لكل صفحة × عرض × الدور المناسب:
//    - axe-core (WCAG 2.0/2.1/2.2 A وAA): التباين، مقاس الأهداف، الأسماء والوسوم…
//    - تجاوز العرض الأفقي والعناصر المسببة له.
//    - نص أصغر من 12px.
//    - أهداف لمس أصغر من 24px (WCAG 2.5.8) وأزرار وحقول أقل من 44px (معيار المنصة).
//    - مؤشر التركيز بلوحة المفاتيح (العرض الأكبر): وجوده وتباينه ≥ 3:1 مع الخلفية المجاورة،
//      كل عناصر الصفحة حتى التذييل (حد 160)، مع تمييز الخلفيات الداكنة (التذييل والأقسام بلون الحبر) حيث تكون الحلقة الفولاذية غير كافية.
//    - لقطة صفحة كاملة.
// 4) تقرير report.md بالعربية ومعرض index.html في مجلد الناتج. لا يغيّر أي ملف في المشروع.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { startFreshEnv, WEB } from "./lib/fresh-env.mjs";

const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const WIDTHS = opt("widths", "390,768,1366").split(",").map(Number);
const ONLY = opt("only", "");
const SKIP_DATA = process.argv.includes("--no-data");
const DESKTOP = Math.max(...WIDTHS);
const HEIGHT = { 390: 844, 768: 1024 };

const { default: puppeteer } = await import("puppeteer-core");
const AXE = readFileSync(join(WEB, "node_modules", "axe-core", "axe.min.js"), "utf8");
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe", process.env.CHROMIUM_PATH].filter(Boolean).find(existsSync);
if (!exe) throw new Error("لا يوجد متصفح Chrome/Edge لتشغيل الفحص.");

const env = await startFreshEnv({ tag: "audit" });
const OUT = resolve(opt("out", join(env.paths.out, "audit")));
// تشغيل واحد (ثيم واحد)؛ البنية تبقى قابلة لتشغيلات متعددة بمجلدات منفصلة
const RUNS = [null];
const outFor = (t) => (t ? join(OUT, t) : OUT);
for (const t of RUNS) mkdirSync(join(outFor(t), "shots"), { recursive: true });
const resultsBy = Object.fromEntries(RUNS.map((t) => [t ?? "", []]));
const dataRuns = [];
let browser;

try {
  /* ── البيانات ── */
  if (!SKIP_DATA) {
    dataRuns.push(env.runSuite("workspace", "tests/e2e/workspace.e2e.mjs", [join(env.paths.out, "workspace")]));
    dataRuns.push(env.runSuite("completion", "tests/e2e/completion.e2e.mjs", [join(env.paths.out, "workspace")]));
    dataRuns.push(env.runSuite("quantities", "tests/e2e/quantities-plan.e2e.mjs", [env.paths.fixtures, join(env.paths.out, "quantities")]));
  }
  const fx = JSON.parse(readFileSync(env.paths.fixtures, "utf8"));
  const readJson = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null);
  const ws = readJson(join(env.paths.out, "workspace", "ws-state.json"));
  const done = readJson(join(env.paths.out, "workspace", "completion-state.json"));
  const S = Object.fromEntries(Object.entries(fx.accounts).map(([k, v]) => [k, v.session]));
  if (ws) Object.assign(S, { WS_CUST: ws.sessions.CUST, WS_COB: ws.sessions.COB, WS_PM: ws.sessions.PM });

  const html = (who, path) => fetch(env.BASE + path, { headers: who && S[who] ? { Cookie: `eng_session=${S[who]}` } : {} }).then((r) => r.text()).catch(() => "");
  const first = async (who, path, re) => (await html(who, path)).match(re)?.[1] ?? null;
  const reqId = ws?.reqId ?? null;
  const proposal = reqId ? await first("WS_CUST", `/my-requests/${reqId}/compare`, new RegExp(`/my-requests/${reqId}/proposals/([0-9a-f-]{36})`)) : null;
  const company = await first(null, "/companies", /href="\/companies\/([^"?#/]+)"/);
  const engineer = await first(null, "/engineers", /href="\/engineers\/([^"?#/]+)"/);
  const legacySvc = await first(null, "/legacy/services", /href="\/legacy\/services\/([^"?#/]+)"/);
  const provider = await first("ADMIN", "/admin/providers", /href="\/admin\/providers\/((?:engineer|company)\/[0-9a-f-]{36})"/);
  const contract = await first("ADMIN", "/contracts", /href="\/contracts\/([0-9a-f-]{36})"/);
  const plan = await first("CUST", "/quantities/plan", /\/quantities\/plan\/([0-9a-f-]{36})/);
  const estimate = await first("CUST", "/quantities", /\/quantities\/estimates\/([0-9a-f-]{36})/);
  const SVC = "/services/quantity-surveying/qs-full-project";

  /** [المسار، الدور، المسار الفعلي أو null إذا لا توجد بيانات] */
  const R = (route, who, path = route) => ({ route, who, path });
  const routes = [
    R("/", null), R("/academy", null), R("/careers", null), R("/companies", null), R("/companies/[slug]", null, company && `/companies/${company}`),
    R("/discover", null), R("/engineers", null), R("/engineers/[slug]", null, engineer && `/engineers/${engineer}`), R("/forgot-password", null), R("/join", null),
    R("/legacy", null), R("/legacy/home", null), R("/legacy/services", null), R("/legacy/services/[slug]", null, legacySvc && `/legacy/services/${legacySvc}`),
    R("/login", null), R("/privacy", null), R("/register", null), R("/resources", null), R("/search", null), R("/services", null),
    R("/services/[slug]", null, "/services/quantity-surveying"), R("/services/[slug]/[service]", null, SVC), R("/services/[slug]/[service]/request", "CUST", `${SVC}/request`),
    R("/specialties", null), R("/terms", null), R("/tools", null),
    R("/quantities", null), R("/quantities/estimate", "CUST"), R("/quantities/estimates/[id]", "CUST", estimate && `/quantities/estimates/${estimate}`),
    R("/quantities/plan", "CUST"), R("/quantities/plan/demo", null), R("/quantities/plan/[planId]", "CUST", plan && `/quantities/plan/${plan}`),
    R("/dashboard", "WS_CUST"), R("/my-requests", "WS_CUST"), R("/my-requests/[id]", "WS_CUST", reqId && `/my-requests/${reqId}`),
    R("/my-requests/[id]/agreement", "WS_CUST", reqId && `/my-requests/${reqId}/agreement`), R("/my-requests/[id]/compare", "WS_CUST", reqId && `/my-requests/${reqId}/compare`),
    R("/my-requests/[id]/proposals/[pid]", "WS_CUST", proposal && `/my-requests/${reqId}/proposals/${proposal}`), R("/my-requests/[id]/workspace", "WS_CUST", reqId && `/my-requests/${reqId}/workspace`),
    R("/notifications", "WS_CUST"), R("/account", "WS_CUST"), R("/account/password", "WS_CUST"), R("/account/verify-phone", "ENG"),
    R("/provider", "WS_COB"), R("/provider/profile", "WS_COB"), R("/provider/requests", "WS_COB"), R("/provider/requests/[id]", "WS_COB", reqId && `/provider/requests/${reqId}`),
    R("/provider/requests/[id]/agreement", "WS_COB", reqId && `/provider/requests/${reqId}/agreement`), R("/provider/requests/[id]/workspace", "WS_PM", reqId && `/provider/requests/${reqId}/workspace`),
    R("/provider/services", "WS_COB"), R("/provider/team", "WS_COB"), R("/provider/verification", "WS_COB"),
    R("/engineer", "ENG"), R("/invitations", "INVITEE"), R("/welcome", "NONAME"),
    R("/admin", "ADMIN"), R("/admin/disputes", "ADMIN"), R("/admin/disputes/[id]", "ADMIN", done?.disputeId && `/admin/disputes/${done.disputeId}`),
    R("/admin/legacy-requests", "ADMIN"), R("/admin/market-requests", "ADMIN"), R("/admin/prices", "ADMIN"), R("/admin/providers", "ADMIN"),
    R("/admin/providers/[type]/[id]", "ADMIN", provider && `/admin/providers/${provider}`), R("/admin/settings", "ADMIN"), R("/admin/takeoff-rates", "ADMIN"),
    R("/admin/tools-access", "ADMIN"), R("/admin/tools-settings", "ADMIN"), R("/admin/users", "ADMIN"), R("/tools/prices", "ADMIN"),
    R("/contracts", "ADMIN"), R("/contracts/new", "ADMIN"), R("/contracts/[id]", "ADMIN", contract && `/contracts/${contract}`),
    R("/requests/new/[service]", "LEGACY", `/requests/new/quantities?id=${fx.legacyDraft}`), R("/requests/[id]", "LEGACY", `/requests/${fx.legacyDraft}`),
    R("/requests/[id]/report", "LEGACY", `/requests/${fx.legacyDraft}/report`),
  ].filter((r) => !ONLY || r.route.startsWith(ONLY));

  /* ── الفحص ── */
  browser = await puppeteer.launch({ executablePath: exe, headless: true, args: ["--no-sandbox", "--hide-scrollbars"] });
  const ROLE_AR = { null: "زائر", CUST: "عميل", WS_CUST: "عميل (له طلب)", WS_COB: "مالك شركة", WS_PM: "مدير مشروع", ENG: "مهندس", INVITEE: "مدعو", NONAME: "عميل بلا اسم", ADMIN: "مدير", LEGACY: "عميل سابق" };
  for (const theme of RUNS) {
  const results = resultsBy[theme ?? ""];
  const DIR = outFor(theme);
  if (theme) console.log(`
══ الثيم: ${theme} ══`);
  for (const r of routes) {
    const row = { route: r.route, path: r.path, role: ROLE_AR[r.who] ?? r.who, widths: {} };
    results.push(row);
    if (!r.path) { row.noData = true; console.log("— بلا بيانات:", r.route); continue; }
    for (const w of [...WIDTHS].sort((a, b) => b - a)) for (let attempt = 0; attempt < 2; attempt++) {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
      try {
        await page.setViewport({ width: w, height: HEIGHT[w] ?? 900, deviceScaleFactor: 1, isMobile: w < 500, hasTouch: w < 500 });
        if (r.who && S[r.who]) await page.setCookie({ name: "eng_session", value: S[r.who], url: env.BASE });
        const resp = await page.goto(env.BASE + r.path, { waitUntil: "networkidle0", timeout: 240_000 });
        // المحاولة الثانية: صفحات تحوّل المستخدم بعد التحميل (مثل /login لمن سجّل دخوله) — يُنتظر اكتمال التحويل ثم تُفحص الوجهة
        if (attempt === 1) { await new Promise((ok) => setTimeout(ok, 2500)); await page.waitForNetworkIdle({ idleTime: 500, timeout: 60_000 }).catch(() => {}); }
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        const finalPath = new URL(page.url()).pathname;
        // مؤشر خادم التطوير (Compiling…) ليس من الموقع: يُخفى من اللقطات ويُستثنى من الفحص
        await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
        await page.addScriptTag({ content: AXE });
        const axe = await page.evaluate(async () => {
          const res = await window.axe.run({ exclude: [["nextjs-portal"]] }, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }, resultTypes: ["violations"] });
          return res.violations.map((v) => ({
            id: v.id, impact: v.impact, help: v.help,
            nodes: v.nodes.slice(0, 40).map((n) => ({ target: n.target.join(" "), html: n.html.slice(0, 160), data: n.any?.[0]?.data ?? null, summary: (n.failureSummary || "").slice(0, 200) })),
            count: v.nodes.length,
          }));
        });
        const layout = await page.evaluate(() => {
          const vw = window.innerWidth;
          const vis = (el) => { const s = getComputedStyle(el); const b = el.getBoundingClientRect(); return s.visibility !== "hidden" && s.display !== "none" && +s.opacity > 0 && b.width > 0 && b.height > 0; };
          const desc = (el) => `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/).slice(0, 4).join(".") : ""}`;
          const txt = (el) => (el.innerText || el.getAttribute("aria-label") || el.value || "").trim().replace(/\s+/g, " ").slice(0, 50);
          const clipped = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) return true; } return false; };
          const overflow = document.documentElement.scrollWidth > vw + 1;
          const offenders = [];
          if (overflow) for (const el of document.body.querySelectorAll("*")) { if (offenders.length >= 8) break; const b = el.getBoundingClientRect(); if ((b.right > vw + 1 || b.left < -1) && b.width > 0 && vis(el) && !clipped(el)) offenders.push({ el: desc(el), text: txt(el), left: Math.round(b.left), right: Math.round(b.right) }); }
          const small = new Map();
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const el = n.parentElement; if (!el || !n.textContent.trim() || !vis(el)) continue;
            // نصوص الرسم داخل SVG تُقاس بحجمها المعروض فعلاً (تتغير مع تكبير المخطط) لا بوحدات viewBox
            const fs = el.closest("svg") ? el.getBoundingClientRect().height * 0.8 : parseFloat(getComputedStyle(el).fontSize);
            if (fs < 12) { const k = `${desc(el)}|${fs}`; if (!small.has(k)) small.set(k, { el: desc(el), size: fs, text: n.textContent.trim().slice(0, 40) }); }
          }
          const tiny = []; const short = [];
          for (const el of document.querySelectorAll("a[href],button,input:not([type=hidden]),select,textarea,[role=button],summary,[tabindex]:not([tabindex='-1'])")) {
            if (!vis(el)) continue;
            const b = el.getBoundingClientRect();
            // المخفي بصرياً (sr-only بحجم 1×1) ليس هدف لمس؛ تسميته أو زره هو الهدف
            if (b.width <= 1 && b.height <= 1) continue;
            const inline = el.tagName === "A" && getComputedStyle(el).display === "inline" && el.parentElement && /^(P|LI|SPAN|TD|DD)$/.test(el.parentElement.tagName);
            if (!inline && (b.width < 24 || b.height < 24)) tiny.push({ el: desc(el), text: txt(el), w: Math.round(b.width), h: Math.round(b.height) });
            else if (/^(BUTTON|INPUT|SELECT)$/.test(el.tagName) && b.height < 44 && !["checkbox", "radio", "range", "color"].includes(el.type)) short.push({ el: desc(el), text: txt(el), h: Math.round(b.height) });
          }
          return { overflow, scrollWidth: document.documentElement.scrollWidth, offenders, small: [...small.values()].slice(0, 25), smallCount: small.size, tiny: tiny.slice(0, 25), tinyCount: tiny.length, short: short.slice(0, 25), shortCount: short.length };
        });
        // اللقطة قبل جولة التركيز: تُظهر الصفحة كما يراها المستخدم (جولة Tab قد تمرّر الصفحة)
        await page.evaluate(() => window.scrollTo(0, 0));
        const shot = `${r.route.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") || "home"}-${w}.jpg`;
        // لقطة الصفحة كاملة بتكبير نافذة العرض إلى ارتفاع الصفحة ثم لقطة عادية: خيار fullPage في Chromium يزيح الصفحات
        // القصيرة باتجاه RTL أفقياً (أثر في اللقطة فقط؛ القياس الفعلي لا يُظهر أي تجاوز)
        {
          const vp = page.viewport();
          const fullH = await page.evaluate(() => Math.ceil(Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)));
          await page.setViewport({ ...vp, height: Math.max(vp.height, fullH) });
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: join(DIR, "shots", shot), type: "jpeg", quality: 62 });
          await page.setViewport(vp);
        }
        let focus = null;
        let focusScroll = null;
        if (w === DESKTOP) {
          focus = [];
          // تُقاس الحالة النهائية للتركيز: الانتقالات (transition-colors يحرّك outline-color في Tailwind 4) تُعطَّل أثناء القياس فقط
          await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" });
          await page.evaluate(() => { window.scrollTo(0, 0); document.activeElement?.blur?.(); });
          for (let i = 0; i < 160; i++) {
            await page.keyboard.press("Tab");
            const f = await page.evaluate(() => {
              const el = document.activeElement;
              if (!el || el === document.body) return null;
              const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
              const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
              const cr = (x, y) => { const a = lum(x), b = lum(y); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
              const blend = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
              const bgOf = (start) => { const layers = []; let img = false; for (let p = start; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.backgroundImage !== "none" && !s.backgroundImage.startsWith("linear-gradient(rgba(0, 0, 0, 0)")) img = true; const c = parse(s.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } } let out = { r: 255, g: 255, b: 255, a: 1 }; for (const l of layers.reverse()) out = blend(l, out); return { color: out, img }; };
              const st = (e) => { const s = getComputedStyle(e); return { outline: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 ? s.outlineColor : null, inset: parseFloat(s.outlineOffset) < 0, shadow: s.boxShadow, border: s.borderTopColor, bw: parseFloat(s.borderTopWidth), bg: s.backgroundColor }; };
              const on = st(el);
              const r = el.getBoundingClientRect();
              const name = (el.innerText || el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40);
              el.blur();
              const off = st(el);
              el.focus({ focusVisible: true });
              // الحلقة تُرسم خارج العنصر فتُقارن بخلفية الأب؛ الحد الخارجي بإزاحة سالبة (داخل العنصر) يُقارن بخلفية العنصر نفسه
              const bg = bgOf(on.outline && on.inset ? el : el.parentElement);
              const cands = [];
              if (on.outline) cands.push({ kind: "outline", c: parse(on.outline) });
              if (on.shadow !== "none" && on.shadow !== off.shadow) for (const m of on.shadow.matchAll(/rgba?\([^)]+\)/g)) cands.push({ kind: "ring", c: parse(m[0]) });
              if (on.border !== off.border && on.bw > 0) cands.push({ kind: "border", c: parse(on.border) });
              const changedBg = on.bg !== off.bg;
              const scored = cands.filter((x) => x.c && x.c.a > 0).map((x) => ({ kind: x.kind, color: `rgb(${x.c.r},${x.c.g},${x.c.b})${x.c.a < 1 ? ` a=${x.c.a}` : ""}`, ratio: +cr(blend(x.c, bg.color), bg.color).toFixed(2) }));
              const best = scored.sort((a, b) => b.ratio - a.ratio)[0] ?? null;
              const dark = lum(bg.color) < 0.2;
              return { name, tag: el.tagName.toLowerCase(), y: Math.round(r.top + window.scrollY), bg: `rgb(${Math.round(bg.color.r)},${Math.round(bg.color.g)},${Math.round(bg.color.b)})`, dark, bgImage: bg.img, best, changedBg, ok: !!best && best.ratio >= 3 };
            });
            if (!f) continue;
            // تمرير أفقي للصفحة كلها بسبب التركيز (مشكلة فعلية لمستخدم لوحة المفاتيح)
            if (!focusScroll) { const sx = await page.evaluate(() => Math.round(window.scrollX)); if (sx !== 0) focusScroll = { scrollX: sx, name: f.name, tag: f.tag, y: f.y }; }
            if (focus.some((x) => x.name === f.name && x.y === f.y)) break;
            focus.push(f);
          }
        }
        row.widths[w] = { status: resp?.status() ?? null, finalPath, axe, layout, focus, focusScroll, shot, errors };
        if (focusScroll) console.log(`  ↔ التركيز مرّر الصفحة أفقياً ${focusScroll.scrollX}px عند: ${focusScroll.tag} «${focusScroll.name}»`);
        const c = axe.find((v) => v.id === "color-contrast")?.count ?? 0;
        // نجح القياس: لا حاجة لمحاولة ثانية
        attempt = 2;
        console.log(`${theme ? theme + " " : ""}${r.route} @${w}: contrast ${c}, axe ${axe.length}, overflow ${layout.overflow ? "نعم" : "لا"}, <12px ${layout.smallCount}, <24px ${layout.tinyCount}${focus ? `, focus fail ${focus.filter((x) => !x.ok).length}/${focus.length}` : ""}`);
      } catch (e) {
        // الصفحة انتقلت أثناء الفحص (تحويل أو إعادة تحميل من خادم التطوير): محاولة ثانية مرة واحدة
        if (attempt === 0 && /Execution context was destroyed|detached Frame/.test(String(e))) { console.log(`${r.route} @${w}: إعادة المحاولة`); continue; }
        row.widths[w] = { error: String(e).slice(0, 300) };
        console.log(`${r.route} @${w}: خطأ ${String(e).slice(0, 120)}`);
      } finally {
        await page.close();
      }
    }
  }
  }
} finally {
  await browser?.close();
  env.stop();
}

const { buildReport } = await import("./lib/audit-report.mjs");
const summary = [];
for (const t of RUNS) {
  const results = resultsBy[t ?? ""];
  const DIR = outFor(t);
  writeFileSync(join(DIR, "results.json"), JSON.stringify({ theme: t, widths: WIDTHS, dataRuns, results }, null, 1));
  buildReport(DIR, { widths: WIDTHS, dataRuns, results, run: env.paths.run });
  const all = results.flatMap((r) => Object.values(r.widths));
  const sum = (f) => all.reduce((n, x) => n + (x.axe ? f(x) : 0), 0);
  summary.push({
    theme: t,
    pages: all.filter((x) => x.axe).length,
    errors: all.filter((x) => x.error).length,
    contrast: sum((x) => x.axe.find((v) => v.id === "color-contrast")?.count ?? 0),
    focusFail: sum((x) => (x.focus ?? []).filter((f) => !f.ok).length),
    overflow: all.filter((x) => x.layout?.overflow).length,
  });
  console.log(`\nالتقرير: ${join(DIR, "report.md")}\nالمعرض: ${join(DIR, "index.html")}`);
}
console.log("\nالملخص:");
console.table(summary);
