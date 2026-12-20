import type { QConfig } from "@/config/quantities";
import { roundTo } from "../core";
import type { BoqItem, Indicator, Line, Section } from "../model";

/**
 * ملخص المشروع: مؤشرات التدقيق وجدول الكميات الموحّد (بلا أسعار).
 * يدخل الجدول الموحّد بنود الأعمال فقط؛ تفاصيل المواد (سمنت، رمل، أعداد) تبقى في أقسامها.
 */

const MATERIAL_SUFFIX = /\.(cement|sand|gravel|count|bags|liters|frames|glass|mortar)$/;
const EXCLUDED = /^(rooms\.area|walls\.length\..*|concrete\.structural|finishes\.plaster\.volume|rebar\.(?!total$).*)$/;

export function isBoqLine(l: Line) {
  return !MATERIAL_SUFFIX.test(l.key) && !EXCLUDED.test(l.key);
}

export function buildBoq(sections: Section[]): BoqItem[] {
  const out: BoqItem[] = [];
  sections.forEach((s, si) => {
    let n = 0;
    for (const l of s.lines) {
      if (!isBoqLine(l)) continue;
      n += 1;
      out.push({ no: `${si + 1}.${n}`, description: l.title, unit: l.unit, qty: l.qty, src: l.src, conf: l.conf, note: l.note ?? (l.estimate ? "تقدير أولي" : ""), section: s.key });
    }
  });
  return out;
}

export function indicators(cfg: QConfig, builtArea: number, bricks: number, concrete: number, steelKg: number): Indicator[] {
  const d = cfg.general.decimals.value;
  const I = cfg.indicators;
  const mk = (key: string, label: string, unit: string, value: number, min: number, max: number): Indicator => ({ key, label, unit, value: roundTo(value, d), min, max, ok: value >= min && value <= max });
  const out: Indicator[] = [];
  if (builtArea > 0 && bricks > 0) out.push(mk("bricksPerM2", "طابوق لكل م² مبني", "طابوقة/م²", bricks / builtArea, I.bricksPerM2Min.value, I.bricksPerM2Max.value));
  if (builtArea > 0 && concrete > 0) out.push(mk("concretePerM2", "خرسانة لكل م² مبني", "م³/م²", concrete / builtArea, I.concretePerM2Min.value, I.concretePerM2Max.value));
  if (concrete > 0 && steelKg > 0) out.push(mk("steelPerM3", "حديد لكل م³ خرسانة", "كغم/م³", steelKg / concrete, I.steelPerM3Min.value, I.steelPerM3Max.value));
  return out;
}
