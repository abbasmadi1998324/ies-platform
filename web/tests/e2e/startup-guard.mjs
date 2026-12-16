// إقلاع خادم إنتاج حقيقي (next start على بناء موجود): متغير ممنوع ← يرفض الإقلاع ويطبع اسمه؛ بلا مخالفة أو بقفل تجربة ← يقلع.
// التشغيل من مجلد web بعد next build: node tests/e2e/startup-guard.mjs
import { spawn } from "node:child_process";
import { join } from "node:path";

const NEXT = join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const PORT = 3299 + Math.floor(Math.random() * 500);
let ok = 0, n = 0;
const check = (name, c, x) => { n++; if (c) ok++; console.log(c ? "✓" : "✗", name, c ? "" : JSON.stringify(x ?? "")); };

/** يشغّل next start ويعيد: exited (برمز) أو ready (أجاب /api/health) خلال المهلة */
function boot(extraEnv, ms = 60000) {
  return new Promise((resolve) => {
    const env = { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", SESSION_SECRET: "x".repeat(40) };
    for (const k of ["DATABASE_URL", "ALLOW_LOCAL_DB", "ALLOW_LOCAL_STORAGE", "PGLITE_DIR", "LOCAL_STORAGE_DIR", "STAGING_BASIC_AUTH", "STAGING_OTP_LOG", "SITE_NOINDEX", "DEV_DISABLE_RATE_LIMIT", "STAFF_PASSWORD", "ADMIN_PASSWORD", "OTP_PROVIDER"]) delete env[k];
    Object.assign(env, extraEnv);
    const child = spawn(process.execPath, [NEXT, "start", "-p", String(PORT)], { env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    let done = false;
    const finish = (r) => { if (done) return; done = true; clearInterval(poll); clearTimeout(timer); if (child.exitCode === null) child.kill(); resolve({ ...r, out }); };
    child.on("exit", (code) => finish({ exited: true, code }));
    const poll = setInterval(async () => {
      try {
        const r = await fetch(`http://127.0.0.1:${PORT}/api/health`, { signal: AbortSignal.timeout(1000) });
        if (r.ok) finish({ ready: true });
      } catch { /* لم يجهز بعد */ }
    }, 500);
    const timer = setTimeout(() => finish({ timeout: true }), ms);
  });
}

let r = await boot({ ALLOW_LOCAL_DB: "true", STAFF_PASSWORD: "old-shared-password" });
check("ALLOW_LOCAL_DB وSTAFF_PASSWORD: يرفض الإقلاع برمز غير صفري", r.exited && r.code !== 0, r);
check("السجل يذكر الاسمين", r.out.includes("ALLOW_LOCAL_DB") && r.out.includes("STAFF_PASSWORD"), r.out.slice(-400));
check("السجل لا يذكر القيمة", !r.out.includes("old-shared-password"));

r = await boot({ STAGING_OTP_LOG: "true" });
check("STAGING_OTP_LOG بلا قفل: يرفض الإقلاع", r.exited && r.code !== 0 && r.out.includes("STAGING_OTP_LOG"), r.out.slice(-300));

r = await boot({ OTP_PROVIDER: "console" });
check("OTP_PROVIDER=console: يرفض الإقلاع", r.exited && r.code !== 0 && r.out.includes("OTP_PROVIDER=console"), r.out.slice(-300));

r = await boot({});
check("إنتاج نظيف: يقلع ويجيب /api/health", r.ready === true, r);

r = await boot({ STAGING_BASIC_AUTH: "qa:Correct-Horse-Battery-9", STAGING_OTP_LOG: "true", SITE_NOINDEX: "true" });
check("نسخة تجربة مقفلة: تقلع", r.ready === true, r);

console.log(`\n${ok}/${n} passed`);
process.exit(ok === n ? 0 : 1);
