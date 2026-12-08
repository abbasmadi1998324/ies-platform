// تشغيل اختبارات الأمان: كل ملف في قاعدة PGlite مؤقتة جديدة وسر جلسات عشوائي — لا تُلمس قاعدة التطوير ولا تُستخدم أسرار حقيقية.
// الاستخدام: npm run test:security   (أو node tests/run.mjs otp لتشغيل ملف واحد)
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const only = process.argv[2];
const files = readdirSync("tests/security").filter((f) => f.endsWith(".test.mts") && (!only || f.startsWith(only)));
let failed = 0;
for (const f of files) {
  const dir = mkdtempSync(join(tmpdir(), "eng-test-db-"));
  console.log(`\n══ ${f}`);
  const r = spawnSync("npx", ["tsx", "--tsconfig", "tsconfig.json", "-r", "./tests/support/server-only-stub.cjs", `tests/security/${f}`], {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: {
      ...process.env,
      PGLITE_DIR: join(dir, "db"),
      ALLOW_LOCAL_DB: "true",
      DATABASE_URL: "",
      SESSION_SECRET: randomBytes(32).toString("hex"),
      DEV_DISABLE_RATE_LIMIT: "",
      S3_ENDPOINT: "",
      SMS_HTTP_URL: "",
      OTP_PROVIDER: "",
    },
  });
  if (r.status !== 0) failed++;
  rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `\n✗ ${failed} ملف(ات) فشلت` : `\n✓ كل ملفات الاختبار نجحت (${files.length})`);
process.exit(failed ? 1 : 0);
