// بيئة اختبار معزولة نظيفة (مشتركة بين npm run e2e:fresh و npm run audit:ui).
//
// - تنسخ الشيفرة (بلا node_modules ولا .next ولا .data ولا ملفات .env) إلى %TEMP%/ies-e2e/<الوقت>/web
//   وتربط node_modules بمجلد المشروع (رابط junction).
// - قاعدة PGlite جديدة فارغة، تخزين جديد، أسرار عشوائية؛ الترحيلات من الصفر وحسابات اختبار جديدة (seed-nav-fixtures).
// - خادم تطوير على 3100 من النسخة، ويُغلق مع كل عملياته عند الانتهاء أو الخطأ أو الإيقاف.
// - تحتفظ بآخر KEEP_RUNS مجلدات تشغيل وتحذف الأقدم تلقائياً (بعد فك رابط node_modules أولاً، فلا يُمس المشروع).
// - ترفض العمل إذا كان DATABASE_URL مضبوطاً أو المنفذ 3100 مشغولاً، ولا تلمس قاعدة التطوير ولا خادم 3000.
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, parse, relative, resolve, sep } from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

export const WEB = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const PORT = 3100;
export const BASE = `http://localhost:${PORT}`;
export const RUNS_ROOT = join(tmpdir(), "ies-e2e");
export const KEEP_RUNS = 5;
const RUN_NAME = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z(-[a-z]+)?$/;
const isWin = process.platform === "win32";
export const log = (...m) => console.log("[fresh-env]", ...m);

const portFree = () =>
  new Promise((ok) => {
    const s = createServer()
      .once("error", () => ok(false))
      .once("listening", () => s.close(() => ok(true)))
      .listen(PORT);
  });

/** يحذف مجلد تشغيل قديم بأمان: يفك رابط node_modules أولاً، ويرفض الحذف إذا بقي أي رابط داخله */
function removeRun(dir) {
  const nm = join(dir, "web", "node_modules");
  let st = null;
  try { st = lstatSync(nm); } catch {}
  if (st) {
    // junction على Windows يظهر رابطاً؛ unlink يفك الرابط فقط ولا يمس node_modules الأصلي
    if (!st.isSymbolicLink()) { log("تُرك مجلد قديم لأن node_modules فيه ليس رابطاً:", dir); return false; }
    unlinkSync(nm);
  }
  // كل الروابط داخل المجلد. روابط Turbopack داخل web/.next (تشير إلى حزم node_modules الأصلية) تُفك؛
  // فك الرابط لا يمس هدفه. أي رابط آخر يوقف الحذف كاملاً دون تغيير شيء.
  const links = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      const st = lstatSync(p);
      if (st.isSymbolicLink()) links.push(p);
      else if (st.isDirectory()) walk(p);
    }
  };
  walk(dir);
  const nextDir = join(dir, "web", ".next") + sep;
  const foreign = links.find((l) => !l.startsWith(nextDir));
  if (foreign) {
    log("تُرك مجلد قديم لأنه يحتوي رابطاً خارج .next:", foreign);
    return false;
  }
  for (const l of links) unlinkSync(l);
  rmSync(dir, { recursive: true, force: true });
  return true;
}

/** يبقي أحدث (KEEP_RUNS − 1) مجلدات قبل إنشاء الجديد، فيكون المجموع KEEP_RUNS */
export function pruneRuns() {
  if (!existsSync(RUNS_ROOT)) return;
  const runs = readdirSync(RUNS_ROOT)
    .filter((n) => RUN_NAME.test(n) && lstatSync(join(RUNS_ROOT, n)).isDirectory())
    .sort();
  for (const n of runs.slice(0, Math.max(0, runs.length - (KEEP_RUNS - 1)))) {
    if (removeRun(join(RUNS_ROOT, n))) log("حُذف مجلد تشغيل قديم:", n);
  }
}

/**
 * ينشئ البيئة ويشغّل الخادم ويعيد أدوات التشغيل. يجب استدعاء stop() في finally.
 * @param {{ tag?: string }} opts tag يُضاف لاسم المجلد (مثل audit)
 */
export async function startFreshEnv(opts = {}) {
  if (process.env.DATABASE_URL) throw new Error("مرفوض: DATABASE_URL مضبوط. البيئة المعزولة لقاعدة PGlite فقط.");
  if (!(await portFree())) throw new Error(`المنفذ ${PORT} مستخدم. أوقف الخادم المعزول السابق أولاً (لا يُوقف هذا السكربت عمليات لم يشغّلها).`);

  pruneRuns();
  const stamp = new Date().toISOString().replace(/[:.]/g, "-") + (opts.tag ? `-${opts.tag}` : "");
  const RUN = join(RUNS_ROOT, stamp);
  const COPY = join(RUN, "web");
  const paths = { run: RUN, copy: COPY, db: join(RUN, "db"), storage: join(RUN, "storage"), out: join(RUN, "results"), fixtures: join(RUN, "fixtures.json") };
  mkdirSync(paths.out, { recursive: true });
  mkdirSync(paths.storage, { recursive: true });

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
  writeFileSync(cfgPath, cfg.replace("turbopack: {", `turbopack: {\n    root: ${JSON.stringify(root)}, // نسخة الاختبار المعزولة فقط`));
  log("مجلد التشغيل:", RUN);

  const env = {
    ...process.env,
    DATABASE_URL: "",
    PGLITE_DIR: paths.db,
    LOCAL_STORAGE_DIR: paths.storage,
    ALLOW_LOCAL_DB: "true",
    ALLOW_LOCAL_STORAGE: "true",
    SESSION_SECRET: randomBytes(32).toString("hex"),
    DEV_DISABLE_RATE_LIMIT: "true",
    OTP_PROVIDER: "console",
    ADMIN_PHONES: "07700000001",
    ANTHROPIC_API_KEY: "",
    NEXT_TELEMETRY_DISABLED: "1",
  };
  // لا كلمة مرور فريق مشتركة: المدير الأول (ADMIN_PHONES) يُنشأ بأمر الخادم نفسه المستخدم في الإنتاج
  env.E2E_ADMIN_PASSWORD = randomBytes(12).toString("base64url");
  const nextBin = join(WEB, "node_modules", "next", "dist", "bin", "next");
  const tsxBin = join(WEB, "node_modules", "tsx", "dist", "cli.mjs");

  log("قاعدة جديدة: تطبيق الترحيلات وتجهيز الحسابات…");
  const seed = spawnSync(process.execPath, [tsxBin, "--tsconfig", "tsconfig.json", "-r", "./tests/support/server-only-stub.cjs", "tests/support/seed-nav-fixtures.mts", paths.fixtures], { cwd: COPY, env, stdio: "inherit" });
  if (seed.status !== 0 || !existsSync(paths.fixtures)) throw new Error("فشل تجهيز القاعدة وحسابات الاختبار.");
  const admin = spawnSync(process.execPath, ["scripts/set-admin-password.mjs", env.ADMIN_PHONES.split(",")[0]], { cwd: COPY, env: { ...env, ADMIN_PASSWORD: env.E2E_ADMIN_PASSWORD }, stdio: "inherit" });
  if (admin.status !== 0) throw new Error("فشل إنشاء حساب المدير الأول.");

  const serverLog = join(RUN, "server.log");
  const fd = openSync(serverLog, "a");
  const server = spawn(process.execPath, [nextBin, "dev", "-p", String(PORT)], { cwd: COPY, env, stdio: ["ignore", fd, fd], detached: !isWin });
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    try {
      if (isWin) spawnSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], { stdio: "ignore" });
      else process.kill(-server.pid, "SIGTERM");
    } catch {}
  };
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { stop(); process.exit(130); });
  process.on("exit", stop);

  log("تشغيل الخادم على", BASE);
  const end = Date.now() + 300_000;
  for (;;) {
    if (server.exitCode !== null) { stop(); throw new Error(`توقف الخادم مبكراً. السجل: ${serverLog}`); }
    try { if ((await fetch(BASE + "/login", { redirect: "manual" })).status < 500) break; } catch {}
    if (Date.now() > end) { stop(); throw new Error(`الخادم لم يجهز خلال 300 ثانية. السجل: ${serverLog}`); }
    await new Promise((r) => setTimeout(r, 1500));
  }

  const suiteEnv = { ...env, E2E_BASE: BASE, E2E_WEB_DIR: COPY };
  /** يشغّل ملف اختبار من النسخة ويعيد ملخصه (N/M ناجح) */
  const runSuite = (name, file, args) => {
    mkdirSync(join(paths.out, name), { recursive: true });
    log(`── ${name} ──`);
    const r = spawnSync(process.execPath, [join(COPY, file), ...args], { cwd: COPY, env: suiteEnv, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
    process.stdout.write(out);
    writeFileSync(join(paths.out, `${name}.txt`), out);
    const m = out.match(/(\d+)\/(\d+) ناجح/g)?.pop()?.match(/(\d+)\/(\d+)/);
    const pass = m ? +m[1] : 0;
    const total = m ? +m[2] : 0;
    return { name, pass, total, ok: r.status === 0 && !!m && pass === total, crashed: !m || r.status !== 0 };
  };

  return { paths, env: suiteEnv, BASE, runSuite, stop, serverLog };
}
