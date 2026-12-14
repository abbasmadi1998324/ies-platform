import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * يبحث عن أرقام مكتوبة في كود المحرك/الاستخراج (عدا 0 و1 و2) — كل رقم هندسي يجب أن يكون في config/quantities.ts.
 * تُحذف التعليقات والنصوص والتعابير النمطية (regex) قبل الفحص لأن أرقامها ليست معاملات.
 */
const REGEX_LITERAL = new RegExp(String.raw`([=(,:?&|!]\s*)\/(?:\\.|\[(?:\\.|[^\]\\])*\]|[^\/\n\\\[])+\/[gimsuy]*`, "g");

export function scanLiterals(dir, { strip = false } = {}) {
  const bad = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".ts"))) {
    let code = readFileSync(join(dir, f), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    if (strip)
      code = code
        .replace(REGEX_LITERAL, "$1RE")
        .replace(/"(?:\\.|[^"\\])*"/g, '""')
        .replace(/`(?:\\.|[^`\\])*`/g, "``");
    code.split("\n").forEach((ln, i) => {
      for (const m of ln.matchAll(/(?<![\w.$])(\d+\.\d+|\.\d+|\d+)(?![\w.])/g)) {
        if (!["0", "1", "2"].includes(m[1])) bad.push(`${f}:${i + 1}: ${m[1]}`);
      }
    });
  }
  return bad;
}
