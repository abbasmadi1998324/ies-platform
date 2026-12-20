import type { QConfig } from "@/config/quantities";
import { fmtN, KG_PER_TON, line, sum, weakest } from "../core";
import { elementLabels, type ElementKey, type Line, type QModel } from "../model";
import type { ElementVolume } from "./concrete";
import { detailedRebar } from "./rebarDetail";
import type { OpeningCalc } from "./walls";

/**
 * [ز] حديد التسليح — بترتيب الأولوية لكل عنصر:
 *  1. جدول تسليح مقروء من المخطط: الوزن = Σ العدد × الطول × القطر² ÷ 162 (كغم)
 *  2. تفاصيل التسليح المُدخلة (أقطار، أعداد، تباعد، تراكب، تثبيت، خطافات) — engine/rebarDetail.ts
 *  3. بدونهما: تقدير أولي = حجم العنصر × نسبة الحديد — يُعرض للاسترشاد فقط، ولا يدخل المجموع ولا جدول الكميات
 */
export function rebarSection(
  m: QModel,
  cfg: QConfig,
  els: ElementVolume[],
  openings: OpeningCalc[] = [],
): { lines: Line[]; totalKg: number; estimated: boolean; missing: string[]; estimateKg: number } {
  const d = cfg.general.decimals.value;
  const f = (x: number) => fmtN(x, d);
  const div = cfg.rebar.weightDivisor.value;
  const lines: Line[] = [];
  const detail = detailedRebar(m, cfg, openings);
  let scheduledKg = 0;
  let simpleKg = 0;
  const estimates: Line[] = [];
  for (const e of els) {
    if (e.key === "blinding") continue;
    const key = e.key as ElementKey;
    const sched = m.rebarSchedules[key];
    if (sched && sched.length) {
      const kg = sum(sched.map((r) => (r.count * r.length * r.dia * r.dia) / div));
      scheduledKg += kg;
      lines.push(
        line(cfg, {
          key: `rebar.${key}`,
          title: `حديد ${elementLabels[key]}`,
          unit: "كغم",
          net: kg,
          from: { src: "plan-table", conf: null },
          refs: e.refs,
          formula: sched.map((r) => `${f(r.count)}×${f(r.length)}×${f(r.dia)}²÷${f(div)}`).join(" + "),
        }),
      );
    } else if (!detail.done.has(key) && m.simple) {
      // طريقة العناصر: الحديد = الحجم × النسبة، بالطن مع الهدر — كمية نهائية تدخل المجموع
      const ratio = cfg.rebar[key].value;
      const kg = e.volume * ratio;
      simpleKg += kg;
      lines.push(
        line(cfg, {
          key: `rebar.${key}`,
          title: `حديد ${elementLabels[key]}`,
          unit: "طن",
          net: kg / KG_PER_TON,
          wastePct: cfg.rebar.waste.value,
          from: e.from,
          refs: e.refs,
          formula: `${f(e.volume)} م³ × ${f(ratio)} كغم/م³ = ${f(kg)} كغم ÷ ${KG_PER_TON}`,
        }),
      );
    } else if (!detail.done.has(key)) {
      const ratio = cfg.rebar[key].value;
      estimates.push(
        line(cfg, {
          key: `rebar.estimate.${key}`,
          title: `حديد ${elementLabels[key]} (تقدير أولي — ليس كمية نهائية)`,
          unit: "كغم",
          net: e.volume * ratio,
          from: weakest(e.from, { src: "default", conf: null }),
          refs: e.refs,
          formula: `${f(e.volume)} م³ × ${f(ratio)} كغم/م³ (نسبة تقديرية من الإعدادات)`,
          note: "للاسترشاد فقط: أدخل تفاصيل التسليح لحسابه فعلياً",
          estimate: true,
        }),
      );
    }
  }
  // العناصر المحسوبة بالتفاصيل (ولا جدول لها)
  for (const l of detail.lines) {
    const key = l.key.split(".")[1] as ElementKey;
    if (m.rebarSchedules[key]?.length) continue;
    lines.push(l);
  }
  const detailKg = sum(detail.lines.filter((l) => /^rebar\.[a-zA-Z]+$/.test(l.key) && !m.rebarSchedules[l.key.split(".")[1] as ElementKey]?.length).map((l) => l.net));
  const totalKg = scheduledKg + detailKg + simpleKg;
  if (totalKg > 0 && m.simple) {
    const w = cfg.rebar.waste.value;
    lines.push(
      line(cfg, {
        key: "rebar.total",
        title: "مجموع حديد التسليح",
        unit: "طن",
        net: totalKg / KG_PER_TON,
        wastePct: w,
        from: weakest(...lines),
        formula: `${f(totalKg)} كغم ÷ ${KG_PER_TON} = ${f(totalKg / KG_PER_TON)} طن + هدر ${f(w)}%`,
      }),
    );
  } else if (totalKg > 0) {
    lines.push(
      line(cfg, {
        key: "rebar.total",
        title: "مجموع حديد التسليح المحسوب",
        unit: "طن",
        net: totalKg / KG_PER_TON,
        from: weakest(...lines),
        formula: `${f(totalKg)} كغم ÷ ${KG_PER_TON}${estimates.length ? " (لا يشمل العناصر غير المفصّلة)" : ""}`,
      }),
    );
  }
  const estimateKg = sum(estimates.map((l) => l.net));
  if (estimates.length) {
    lines.push(...estimates);
    lines.push(
      line(cfg, {
        key: "rebar.estimateTotal",
        title: "تقدير أولي لحديد العناصر غير المفصّلة (ليس كمية نهائية)",
        unit: "طن",
        net: estimateKg / KG_PER_TON,
        from: { src: "default", conf: null },
        formula: `${f(estimateKg)} كغم ÷ ${KG_PER_TON}`,
        note: "لا يدخل جدول الكميات",
        estimate: true,
      }),
    );
  }
  return { lines, totalKg, estimated: estimates.length > 0, missing: detail.missing, estimateKg };
}
