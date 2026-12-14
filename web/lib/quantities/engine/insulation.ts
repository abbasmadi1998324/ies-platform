import type { QConfig } from "@/config/quantities";
import { fmtN, line, sum, weakest } from "../core";
import { area, perimeter } from "../geom";
import type { Line, QModel } from "../model";
import type { RoomCalc } from "./rooms";
import type { WallCalc } from "./walls";

/**
 * [هـ] العزل
 *  عزل رطوبة الجدران (DPC) = Σ طول الجدار × سماكته
 *  عزل السطح = مساحة البصمة + محيطها × ارتفاع الرفرة
 *  عزل الحمامات = Σ مساحة الحمام + محيطه × ارتفاع الرفع
 */
export function insulationSection(m: QModel, cfg: QConfig, walls: WallCalc[], rooms: RoomCalc[]): Line[] {
  const d = cfg.general.decimals.value;
  const f = (x: number) => fmtN(x, d);
  const lines: Line[] = [];

  if (walls.length) {
    lines.push(
      line(cfg, {
        key: "insulation.dpc",
        title: "عزل رطوبة تحت الجدران (DPC)",
        unit: "م²",
        net: sum(walls.map((w) => w.length * w.t)),
        from: weakest(...walls.map((w) => w.from)),
        refs: walls.map((w) => w.no),
        formula: walls.map((w) => `${f(w.length)}×${f(w.t)}`).join(" + "),
      }),
    );
  }

  if (m.footprint) {
    const A = area(m.footprint.polygon);
    const P = perimeter(m.footprint.polygon);
    const up = cfg.insulation.parapetUpturn.value;
    lines.push(line(cfg, { key: "insulation.roof", title: "عزل السطح (مع الرفرة)", unit: "م²", net: A + P * up, from: weakest(m.footprint.geo), formula: `${f(A)} + ${f(P)} × ${f(up)}` }));
  }

  const baths = rooms.filter((r) => r.wet === "bath");
  if (baths.length) {
    const up = cfg.insulation.wetUpturn.value;
    lines.push(
      line(cfg, {
        key: "insulation.wet",
        title: "عزل الحمامات والمرافق",
        unit: "م²",
        net: sum(baths.map((r) => r.area + r.perimeter * up)),
        from: weakest(...baths.map((r) => r.from)),
        refs: baths.map((r) => r.no),
        formula: baths.map((r) => `${f(r.area)} + ${f(r.perimeter)}×${f(up)}`).join(" + "),
      }),
    );
  }
  return lines;
}
