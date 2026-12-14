import type { QConfig } from "@/config/quantities";
import { fmtN, KG_PER_TON, line, sum, weakest } from "../core";
import { elementLabels, type ElementKey, type Line, type QModel } from "../model";
import type { ElementVolume } from "./concrete";

/**
 * [ز] حديد التسليح
 *  مع جدول تسليح: الوزن = Σ العدد × الطول × القطر² ÷ 162 (كغم)
 *  بدونه: الوزن = حجم العنصر × نسبة الحديد — تقدير أولي يُستبدل بجدول التسليح
 */
export function rebarSection(m: QModel, cfg: QConfig, els: ElementVolume[]): { lines: Line[]; totalKg: number; estimated: boolean } {
  const d = cfg.general.decimals.value;
  const f = (x: number) => fmtN(x, d);
  const div = cfg.rebar.weightDivisor.value;
  const lines: Line[] = [];
  let estimated = false;
  for (const e of els) {
    if (e.key === "blinding") continue;
    const key = e.key as ElementKey;
    const sched = m.rebarSchedules[key];
    if (sched && sched.length) {
      const kg = sum(sched.map((r) => (r.count * r.length * r.dia * r.dia) / div));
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
    } else {
      const ratio = cfg.rebar[key].value;
      estimated = true;
      lines.push(
        line(cfg, {
          key: `rebar.${key}`,
          title: `حديد ${elementLabels[key]}`,
          unit: "كغم",
          net: e.volume * ratio,
          from: weakest(e.from, { src: "default", conf: null }),
          refs: e.refs,
          formula: `${f(e.volume)} م³ × ${f(ratio)} كغم/م³`,
          note: "تقدير أولي يُستبدل بجدول التسليح",
          estimate: true,
        }),
      );
    }
  }
  const totalKg = sum(lines.map((l) => l.net));
  if (lines.length) {
    lines.push(
      line(cfg, {
        key: "rebar.total",
        title: "مجموع حديد التسليح",
        unit: "طن",
        net: totalKg / KG_PER_TON,
        from: weakest(...lines),
        formula: `${f(totalKg)} كغم ÷ ${KG_PER_TON}`,
        estimate: estimated || undefined,
        note: estimated ? "يشمل تقديرات أولية" : undefined,
      }),
    );
  }
  return { lines, totalKg, estimated };
}
