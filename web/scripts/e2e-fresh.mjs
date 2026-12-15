// تشغيل اختبارات e2e على بيئة معزولة نظيفة بأمر واحد:
//   npm run e2e:fresh                                   tools + navigation + quantities
//   npm run e2e:fresh -- --suites=tools,workspace,completion
// البيئة (نسخة الشيفرة، قاعدة جديدة، حسابات جديدة، خادم 3100، الإغلاق، الاحتفاظ بآخر 5 تشغيلات) في scripts/lib/fresh-env.mjs.
// الحسابات جديدة في كل تشغيل، فلا تتأثر الاختبارات بالحدود اليومية (مثل حد رفع المخططات) من تشغيلات سابقة.
import { join } from "node:path";
import { startFreshEnv } from "./lib/fresh-env.mjs";

const SUITES = {
  tools: { file: "tests/e2e/tools.e2e.mjs", args: (p) => [p.fixtures] },
  navigation: { file: "tests/e2e/navigation.e2e.mjs", args: (p) => [p.fixtures, join(p.out, "navigation")] },
  quantities: { file: "tests/e2e/quantities-plan.e2e.mjs", args: (p) => [p.fixtures, join(p.out, "quantities")] },
  // سلسلة: completion يقرأ ws-state.json الذي يكتبه workspace في المجلد نفسه
  workspace: { file: "tests/e2e/workspace.e2e.mjs", args: (p) => [join(p.out, "workspace")] },
  completion: { file: "tests/e2e/completion.e2e.mjs", args: (p) => [join(p.out, "workspace")] },
};
const arg = process.argv.find((a) => a.startsWith("--suites="));
const chosen = (arg ? arg.slice("--suites=".length) : "tools,navigation,quantities").split(",").filter(Boolean);
for (const s of chosen) if (!SUITES[s]) throw new Error(`مجموعة غير معروفة: ${s}. المتاح: ${Object.keys(SUITES).join(", ")}`);
if (chosen.includes("completion") && chosen.indexOf("workspace") === -1) throw new Error("completion يحتاج workspace قبله في التشغيل نفسه.");

const env = await startFreshEnv();
const summary = [];
try {
  for (const name of chosen) summary.push(env.runSuite(name, SUITES[name].file, SUITES[name].args(env.paths)));
} finally {
  env.stop();
}

console.log("\n════ النتيجة ════");
for (const s of summary) console.log(`${s.ok ? "✓" : "✗"} ${s.name}: ${s.total ? `${s.pass}/${s.total}` : "توقف قبل النهاية"}${s.crashed && s.total ? " (انتهى بخطأ)" : ""}`);
console.log(`مجلد التشغيل (الشيفرة والقاعدة والسجلات والنتائج): ${env.paths.run}`);
process.exitCode = summary.every((s) => s.ok) ? 0 : 1;
