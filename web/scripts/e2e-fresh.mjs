// تشغيل اختبارات e2e على بيئة معزولة نظيفة بأمر واحد:  npm run e2e:fresh [-- --suites=tools,navigation,quantities]
//
// 1) ينسخ الشيفرة (بلا node_modules ولا .next ولا .data ولا ملفات .env) إلى مجلد مؤقت جديد، ويربط node_modules بمجلد المشروع.
// 2) قاعدة PGlite جديدة فارغة وتخزين ملفات جديد وأسرار عشوائية لهذا التشغيل فقط؛ تُطبَّق الترحيلات من الصفر.
// 3) يجهّز حسابات الاختبار (support/seed-nav-fixtures.mts) — حسابات جديدة في كل تشغيل، فلا تتأثر بالحدود اليومية
//    (مثل حد رفع المخططات) من تشغيلات سابقة، ولا يتغير أي حد للمستخدمين.
// 4) يشغّل خادم تطوير على المنفذ 3100 من النسخة، ثم المجموعات المطلوبة بالترتيب، ثم يغلق الخادم وكل عملياته.
//
// لا يلمس قاعدة التطوير (web/.data) ولا خادم 3000 ولا قاعدة الإنتاج: يرفض التشغيل إذا كان DATABASE_URL مضبوطاً
// أو المنفذ 3100 مشغولاً. لا يحذف شيئاً: مجلد التشغيل (الشيفرة المنسوخة والقاعدة والسجلات والنتائج) يبقى ومساره يُطبع في النهاية.
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, parse, relative, resolve, sep } from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 3100;
const BASE = `http://localhost:${PORT}`;
const SUITES = {
  tools: { file: "tests/e2e/tools.e2e.mjs", args: (r) => [r.fixtures] },
  navigation: { file: "tests/e2e/navigation.e2e.mjs", args: (r) => [r.fixtures, join(r.out, "navigation")] },
  quantities: { file: "tests/e2e/quantities-plan.e2e.mjs", args: (r) => [r.fixtures, join(r.out, "quantities")] },
};
const arg = process.argv.find((a) => a.startsWith("--suites="));
const chosen = (arg ? arg.slice("--suites=".length) : "tools,navigation,quantities").split(",").filter(Boolean);
for (const s of chosen) if (!SUITES[s]) throw new Error(`مجموعة غير معروفة: ${s}. المتاح: ${Object.keys(SUITES).join(", ")}`);
if (process.env.DATABASE_URL) throw new Error("مرفوض: DATABASE_URL مضبوط. هذا السكربت لقاعدة PGlite معزولة فقط.");

const isWin = process.platform === "win32";
const log = (...m) => console.log("[e2e:fresh]", ...m);

/* ── المنفذ يجب أن يكون حراً (لا نوقف عمليات لا نملكها) ── */
const portFree = () => new Promise((ok) => { const s = createServer().once("error", () => ok(false)).once("listening", () => s.close(() => ok(true))).listen(PORT); });
if (!(await portFree())) throw new Error(`المنفذ ${PORT} مستخدم. أوقف الخادم المعزول السابق أولاً (لا يُوقف هذا السكربت عمليات لم يشغّلها).`);

/* ── مجلد التشغيل ── */
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const RUN = join(tmpdir(), "ies-e2e", stamp);
const COPY = join(RUN, "web");
const run = { db: join(RUN, "db"), storage: join(RUN, "storage"), out: join(RUN, "results"), fixtures: join(RUN, "fixtures.json") };
mkdirSync(run.out, { recursive: true });
mkdirSync(run.storage, { recursive: true });

const SKIP = new Set(["node_modules", ".next", ".data", "_archive", "test-plans", ".vercel"]);
cpSync(WEB, COPY, {
  recursive: true,
  filter: (src) => {
    const rel = relative(WEB, src);
    if (!rel) return true;
    const top = rel.split(sep)[0];
    const base = parse(src).base;
    return !SKIP.has(top) && !base.startsWith(".env") && !base.endsWith(".tsbuildinfo") && !/^e2e-/.test(top);
  },
});
symlinkSync(join(WEB, "node_modules"), join(COPY, "node_modules"), isWin ? "junction" : "dir");
// Turbopack يحتاج جذراً يضم النسخة ومجلد node_modules الأصلي معاً
const a = resolve(COPY).split(sep);
const b = resolve(WEB).split(sep);
let i = 0;
while (i < a.length && i < b.length && a[i].toLowerCase() === b[i].toLowerCase()) i++;
const root = a.slice(0, i).join("/") || "/";
const cfgPath = join(COPY, "next.config.ts");
const cfg = readFileSync(cfgPath, "utf8");
if (!cfg.includes("turbopack: {")) throw new Error("تعذّر ضبط جذر Turbopack في نسخة الاختبار.");
writeFileSync(cfgPath, cfg.replace("turbopack: {", `turbopack: {\n    root: ${JSON.stringify(root)}, // نسخة e2e:fresh فقط`));
log("مجلد التشغيل:", RUN);

const env = {
  ...process.env,
  DATABASE_URL: "",
  PGLITE_DIR: run.db,
  LOCAL_STORAGE_DIR: run.storage,
  ALLOW_LOCAL_DB: "true",
  ALLOW_LOCAL_STORAGE: "true",
  SESSION_SECRET: randomBytes(32).toString("hex"),
  STAFF_PASSWORD: randomBytes(12).toString("base64url"),
  DEV_DISABLE_RATE_LIMIT: "true",
  OTP_PROVIDER: "console",
  ADMIN_PHONES: "07700000001",
  ANTHROPIC_API_KEY: "",
  NEXT_TELEMETRY_DISABLED: "1",
};
env.E2E_STAFF_PASSWORD = env.STAFF_PASSWORD;
const BIN = (name) => join(WEB, "node_modules", ...(name === "next" ? ["next", "dist", "bin", "next"] : ["tsx", "dist", "cli.mjs"]));

/* ── القاعدة الجديدة + الترحيلات + حسابات الاختبار (والخادم متوقف) ── */
log("قاعدة جديدة: تطبيق الترحيلات وتجهيز الحسابات…");
const seed = spawnSync(process.execPath, [BIN("tsx"), "--tsconfig", "tsconfig.json", "-r", "./tests/support/server-only-stub.cjs", "tests/support/seed-nav-fixtures.mts", run.fixtures], { cwd: COPY, env, stdio: "inherit" });
if (seed.status !== 0 || !existsSync(run.fixtures)) throw new Error("فشل تجهيز القاعدة وحسابات الاختبار.");

/* ── الخادم ── */
const serverLog = join(RUN, "server.log");
const { openSync } = await import("node:fs");
const fd = openSync(serverLog, "a");
const server = spawn(process.execPath, [BIN("next"), "dev", "-p", String(PORT)], { cwd: COPY, env, stdio: ["ignore", fd, fd], detached: !isWin });
let stopped = false;
function stopServer() {
  if (stopped) return;
  stopped = true;
  try {
    if (isWin) spawnSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore" });
    else process.kill(-server.pid, "SIGTERM");
  } catch {}
}
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { stopServer(); process.exit(130); });
process.on("exit", stopServer);

async function waitReady(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (server.exitCode !== null) throw new Error(`توقف الخادم مبكراً. السجل: ${serverLog}`);
    try { if ((await fetch(BASE + "/login", { redirect: "manual" })).status < 500) return; } catch {}
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`الخادم لم يجهز خلال ${ms / 1000} ثانية. السجل: ${serverLog}`);
}

const summary = [];
let failed = false;
try {
  log("تشغيل الخادم على", BASE);
  await waitReady(300_000);
  for (const name of chosen) {
    const s = SUITES[name];
    mkdirSync(join(run.out, name), { recursive: true });
    log(`── ${name} ──`);
    const r = spawnSync(process.execPath, [join(COPY, s.file), ...s.args(run)], { cwd: COPY, env: { ...env, E2E_BASE: BASE, E2E_WEB_DIR: COPY }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
    process.stdout.write(out);
    writeFileSync(join(run.out, `${name}.txt`), out);
    const m = out.match(/(\d+)\/(\d+) ناجح/g)?.pop()?.match(/(\d+)\/(\d+)/);
    const pass = m ? +m[1] : 0;
    const total = m ? +m[2] : 0;
    const ok = r.status === 0 && !!m && pass === total;
    if (!ok) failed = true;
    summary.push({ name, pass, total, ok, crashed: !m || r.status !== 0 });
  }
} finally {
  stopServer();
}

console.log("\n════ النتيجة ════");
for (const s of summary) console.log(`${s.ok ? "✓" : "✗"} ${s.name}: ${s.total ? `${s.pass}/${s.total}` : "توقف قبل النهاية"}${s.crashed && s.total ? " (انتهى بخطأ)" : ""}`);
console.log(`مجلد التشغيل (الشيفرة والقاعدة والسجلات والنتائج): ${RUN}`);
process.exitCode = failed ? 1 : 0;
