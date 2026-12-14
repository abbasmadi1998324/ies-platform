/**
 * قياس دقة «حساب الكميات من المخطط» على مخططات حقيقية محسوبة يدوياً.
 *
 * البنية (المجلد test-plans/ خارج Git):
 *   test-plans/<اسم المخطط>/
 *     plan.pdf | plan.dxf | plan.dwg   ⇐ المخطط
 *     expected.json                     ⇐ القيم اليدوية (القالب: scripts/quantities-expected.template.json)
 *     model.json                        ⇐ (اختياري) نموذج مصحَّح يدوياً لاختبار المحرك وحده
 *
 * ما يُقاس:
 *  1. الاستخراج (المرحلة 2): يُقرأ المخطط ويُكتشف المقياس (أو يُؤخذ من expected.json) ويُستخرج،
 *     ثم تُقارن الأعداد والأطوال والمساحات بالقسم "extract" ⇐ دقة لكل نوع عنصر.
 *     الدقة = 100% − الفرق النسبي (لا تقل عن 0)؛ للغرف: متوسط دقة مساحة كل غرفة مسمّاة (الغرفة غير الموجودة = 0).
 *  2. الكميات: القسم "quantities" يُقارن بنتائج المحرك على model.json إن وُجد، وإلا على النموذج المستخرج.
 *
 * التشغيل: npx tsx scripts/quantities-compare.mts [test-plans]
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { CONFIG_VERSION, resolveConfig } from "@/config/quantities";
import { area } from "@/lib/plan/geom";
import { readCad } from "@/lib/plan/readers/cad";
import { readPdf } from "@/lib/plan/readers/pdf";
import { normalizeAr } from "@/lib/plan/text";
import type { Drawing } from "@/lib/plan/types";
import { computeQuantities } from "@/lib/quantities/engine";
import { extractPlan, type ExtractStats } from "@/lib/quantities/extract";
import type { QModel } from "@/lib/quantities/model";
import { detectScale, scaleMethodLabels } from "@/lib/quantities/plan/scale";

type Expected = {
  tolerancePct?: number;
  page?: number;
  /** متر لكل وحدة رسم — اختياري، لتجاوز الاكتشاف الآلي (مثل معايرة يدوية) */
  metersPerUnit?: number | null;
  extract?: Partial<Record<keyof ExtractStats, number>> & { rooms_m2?: Record<string, number> };
  quantities?: Record<string, number>;
};

const TYPES: { key: keyof ExtractStats; label: string }[] = [
  { key: "walls", label: "عدد الجدران" },
  { key: "external", label: "الجدران الخارجية" },
  { key: "internal", label: "الجدران الداخلية" },
  { key: "wallLength", label: "أطوال الجدران (م)" },
  { key: "doors", label: "الأبواب" },
  { key: "windows", label: "الشبابيك" },
  { key: "openings", label: "الفتحات المفتوحة" },
  { key: "columns", label: "الأعمدة" },
  { key: "rooms", label: "عدد الغرف" },
  { key: "stairs", label: "الدرج" },
  { key: "footprintArea", label: "مساحة البصمة (م²)" },
  { key: "footprintPerimeter", label: "محيط البصمة (م)" },
];
const ROOMS_KEY = "مساحات الغرف";

const accuracy = (got: number | null | undefined, want: number) => {
  if (got === null || got === undefined) return 0;
  if (want === 0) return got === 0 ? 100 : 0;
  return Math.max(0, 100 - (Math.abs(got - want) / Math.abs(want)) * 100);
};
const f1 = (v: number) => v.toFixed(1);

async function readDrawing(file: string, page: number): Promise<Drawing> {
  const bytes = new Uint8Array(readFileSync(file));
  const cfg = resolveConfig();
  if (file.endsWith(".pdf")) return (await readPdf(bytes, { page, minVectorSegs: cfg.plan.scannedMinSegs.value })).drawing;
  return readCad(bytes, file.endsWith(".dxf") ? "dxf" : "dwg");
}

const root = resolve(process.argv[2] ?? "test-plans");
if (!existsSync(root)) {
  console.log(`لا يوجد مجلد ${root}. أنشئه وضع فيه مجلداً لكل مخطط فيه plan.pdf أو plan.dwg أو plan.dxf وexpected.json (القالب في scripts/quantities-expected.template.json).`);
  process.exit(0);
}

const cfg = resolveConfig();
const perType = new Map<string, number[]>();
let failed = 0;
for (const name of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  const dir = join(root, name);
  const expFile = join(dir, "expected.json");
  if (!existsSync(expFile)) {
    console.log(`— ${name}: لا يوجد expected.json`);
    continue;
  }
  const expected = JSON.parse(readFileSync(expFile, "utf8")) as Expected;
  const tol = expected.tolerancePct ?? 3;
  const planFile = ["plan.pdf", "plan.dwg", "plan.dxf"].map((f) => join(dir, f)).find(existsSync);
  const modelFile = join(dir, "model.json");
  console.log(`\n■ ${name}`);

  let extracted: QModel | null = null;
  if (planFile) {
    try {
      const d = await readDrawing(planFile, expected.page ?? 1);
      const det = detectScale(d, cfg);
      const mpu = expected.metersPerUnit ?? det.chosen?.metersPerUnit ?? 0;
      console.log(`  المقياس: ${expected.metersPerUnit ? "من expected.json" : det.chosen ? scaleMethodLabels[det.chosen.method] : "غير مكتشف"} (1 م = ${mpu ? (1 / mpu).toPrecision(5) : "—"} وحدة رسم)`);
      const t0 = Date.now();
      const r = extractPlan(d, mpu, cfg, name);
      extracted = r.model;
      console.log(`  الاستخراج: ${Date.now() - t0} ms`);
      for (const w of r.warnings) console.log(`  ⚠ ${w}`);
      if (expected.extract) {
        console.log(`  ${"العنصر".padEnd(22)} المستخرج   اليدوي    الدقة`);
        for (const t of TYPES) {
          const want = expected.extract[t.key];
          if (typeof want !== "number") continue;
          const got = r.stats[t.key];
          const acc = accuracy(got, want);
          perType.set(t.label, [...(perType.get(t.label) ?? []), acc]);
          console.log(`  ${t.label.padEnd(22)} ${String(got ?? "—").padStart(8)} ${String(want).padStart(8)}   ${f1(acc)}%`);
        }
        const rooms = expected.extract.rooms_m2;
        if (rooms && Object.values(rooms).some((v) => typeof v === "number")) {
          const accs: number[] = [];
          for (const [rn, want] of Object.entries(rooms)) {
            if (typeof want !== "number") continue;
            const room = r.model.rooms.find((x) => normalizeAr(x.name) === normalizeAr(rn));
            const got = room ? area(room.polygon) : null;
            const acc = accuracy(got, want);
            accs.push(acc);
            console.log(`    غرفة «${rn}»: ${got === null ? "غير موجودة" : got.toFixed(2)} م² · اليدوي ${want} · ${f1(acc)}%`);
          }
          const mean = accs.reduce((s, v) => s + v, 0) / accs.length;
          perType.set(ROOMS_KEY, [...(perType.get(ROOMS_KEY) ?? []), mean]);
          console.log(`  ${ROOMS_KEY.padEnd(22)} ${"".padStart(17)}   ${f1(mean)}%`);
        }
      }
    } catch (e) {
      failed++;
      console.log(`  ✖ تعذّرت قراءة المخطط أو استخراجه: ${(e as Error).message}`);
    }
  }

  if (expected.quantities && Object.keys(expected.quantities).length) {
    const model = existsSync(modelFile) ? (JSON.parse(readFileSync(modelFile, "utf8")) as QModel) : extracted;
    if (!model) {
      console.log("  — الكميات: لا يوجد model.json ولا مخطط مستخرج");
      continue;
    }
    console.log(`  الكميات (${existsSync(modelFile) ? "model.json" : "النموذج المستخرج"}، التسامح ±${tol}%):`);
    const res = computeQuantities(model, cfg, CONFIG_VERSION);
    const lines = new Map(res.sections.flatMap((s) => s.lines).map((l) => [l.key, l]));
    for (const [key, want] of Object.entries(expected.quantities)) {
      const got = lines.get(key)?.qty;
      if (got === undefined) {
        failed++;
        console.log(`    ✖ ${key}: غير موجود في النتائج (المتوقع ${want})`);
        continue;
      }
      const diff = want === 0 ? (got === 0 ? 0 : 100) : ((got - want) / want) * 100;
      const ok = Math.abs(diff) <= tol;
      if (!ok) failed++;
      console.log(`    ${ok ? "✔" : "✖"} ${key}: المحرك ${got} · اليدوي ${want} · الفرق ${diff.toFixed(2)}%`);
    }
  }
}

if (perType.size) {
  console.log("\n══ دقة الاستخراج لكل نوع عنصر (متوسط المخططات) ══");
  for (const [label, accs] of perType) console.log(`  ${label.padEnd(22)} ${f1(accs.reduce((s, v) => s + v, 0) / accs.length).padStart(6)}%   (${accs.length} مخطط)`);
}
console.log(failed ? `\n${failed} بند خارج التسامح أو تعذّرت قراءته` : "\nانتهت المقارنة.");
process.exit(failed ? 1 : 0);
