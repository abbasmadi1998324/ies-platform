// إدارة متصفح اختبارات e2e: لا يبقى متصفح أو ملف تعريف مؤقت بعد انتهاء الاختبار، حتى عند الخطأ أو انتهاء المهلة.
// على Windows لا يُنهي edge.kill() إلا المُشغِّل، فتبقى عمليات المتصفح الفرعية تحجز منفذ التصحيح وتعلّق الاختبار التالي.
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";

/** يتأكد أن منفذ التصحيح غير مستخدم قبل التشغيل، بدل الاتصال بمتصفح قديم والتعليق */
export async function assertPortFree(port) {
  try {
    await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(1500) });
  } catch {
    return;
  }
  throw new Error(`منفذ التصحيح ${port} مستخدم من متصفح آخر. أغلق المتصفح المتبقي ثم أعد التشغيل.`);
}

/** يُنهي شجرة عمليات المتصفح كاملة (بالمعرّف ثم بملف التعريف) ويحذف ملف التعريف المؤقت */
export function killBrowser(child, profile) {
  if (process.platform === "win32") {
    if (child?.pid) spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    if (profile) {
      const p = profile.replace(/'/g, "''");
      spawnSync(
        "powershell",
        ["-NoProfile", "-NonInteractive", "-Command", `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${p}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`],
        { stdio: "ignore" },
      );
    }
  } else if (child?.pid) {
    try { child.kill("SIGKILL"); } catch { /* انتهى بالفعل */ }
  }
  if (profile) {
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* يُحذف لاحقاً مع الملفات المؤقتة */ }
  }
}

/** يسجّل التنظيف عند الخروج أو الخطأ أو الإيقاف، ويعيد دالة إيقاف تُستدعى في نهاية الاختبار */
export function guardBrowser(child, profile) {
  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    killBrowser(child, profile);
  };
  process.on("exit", stop);
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) process.on(sig, () => { stop(); process.exit(1); });
  process.on("uncaughtException", (e) => { console.error("ERROR", e?.message ?? e); stop(); process.exit(1); });
  process.on("unhandledRejection", (e) => { console.error("ERROR", e?.message ?? e); stop(); process.exit(1); });
  return stop;
}
