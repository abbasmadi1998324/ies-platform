import type { QConfig } from "@/config/quantities";
import { dflt, emptyModel, openingDefaults, wallDefaults } from "./defaults";
import type { Masonry, OpeningRole, OpeningType, Pt, QModel, QOpening, QRoom, QWall, Src, V, WallKind, WetKind, FloorFinish } from "./model";

/**
 * نموذج تجريبي لصفحة العرض في المرحلة 0 فقط — بيت طابق واحد 10 × 8 م على المحاور.
 * ليس بيانات مشروع حقيقي؛ يوضح فقط كيف تظهر المصادر والثقة والمعادلات.
 * القيم «مستخرجة من المخطط» هنا مفترضة لغرض العرض.
 */

const P = (x: number, y: number): Pt => ({ x, y });
const plan = <T>(v: T, conf = 0.95): V<T> => ({ v, src: "plan", conf });
const of = <T>(v: T, src: Src): V<T> => ({ v, src, conf: null });

export function sampleModel(cfg: QConfig): QModel {
  const m = emptyModel("نموذج تجريبي — بيت 10 × 8 م", cfg);
  m.footprint = { polygon: [P(-0.12, -0.12), P(10.12, -0.12), P(10.12, 8.12), P(-0.12, 8.12)], geo: plan(true as const) };

  const wall = (id: string, a: Pt, b: Pt, kind: WallKind, material: Masonry = "brick", conf = 0.95): QWall => {
    const dfl = wallDefaults(kind, material, cfg);
    return { id, a, b, t: plan(dfl.t.v, conf), kind: plan(kind, conf), material: dflt(material), underBeam: dfl.underBeam, geo: plan(true as const, conf) };
  };
  m.walls = [
    wall("E1", P(0, 0), P(10, 0), "external"),
    wall("E2", P(10, 0), P(10, 8), "external"),
    wall("E3", P(10, 8), P(0, 8), "external"),
    wall("E4", P(0, 8), P(0, 0), "external"),
    wall("I1", P(5, 0), P(5, 8), "internal"),
    wall("I2", P(5, 3), P(10, 3), "internal"),
    wall("I3", P(0, 5), P(5, 5), "internal", "brick", 0.6),
  ];

  const opening = (id: string, wallId: string, type: OpeningType, role: OpeningRole, code: string, at: number, width: number, conf = 0.9): QOpening => {
    const d = openingDefaults(type, role, cfg);
    return { id, wallId, type, role, code, at, width: of(width, "plan-table"), height: d.height, sill: d.sill, geo: plan(true as const, conf) };
  };
  m.openings = [
    opening("o-main", "E3", "door", "main", "D1", 2.5, 1.2),
    opening("o-bed", "I1", "door", "normal", "D2", 4, 0.9),
    opening("o-bath", "I2", "door", "normal", "D3", 1, 0.8),
    opening("o-kit", "I1", "opening", "normal", "", 6.5, 1),
    opening("w-bed", "E1", "window", "normal", "W1", 2.5, 1.5),
    opening("w-bath", "E1", "window", "bath", "W3", 8, 0.6),
    opening("w-salon", "E2", "window", "normal", "W2", 5.5, 2),
    opening("w-kit", "E3", "window", "normal", "W1", 7.5, 1.5, 0.6),
  ];

  const col = (id: string, c: Pt) => ({ id, c, w: plan(0.3), d: plan(0.3), geo: plan(true as const) });
  m.columns = [col("C1", P(0, 0)), col("C2", P(5, 0)), col("C3", P(10, 0)), col("C4", P(10, 8)), col("C5", P(5, 8)), col("C6", P(0, 8))];

  const room = (id: string, name: string, x0: number, y0: number, x1: number, y1: number, wet: WetKind | null, floor: FloorFinish, openingIds: string[]): QRoom => ({
    id,
    name,
    polygon: [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)],
    wet: plan(wet, 0.8),
    floor: dflt(floor),
    openingIds,
    counterLength: null,
    geo: plan(true as const),
  });
  m.rooms = [
    room("r-bed", "غرفة نوم", 0.12, 0.12, 4.94, 4.94, null, "porcelain", ["o-bed", "w-bed"]),
    room("r-kit", "مطبخ", 0.12, 5.06, 4.94, 7.88, "kitchen", "ceramic", ["o-kit", "w-kit"]),
    room("r-bath", "حمام", 5.06, 0.12, 9.88, 2.94, "bath", "ceramic", ["o-bath", "w-bath"]),
    room("r-salon", "صالة", 5.06, 3.06, 9.88, 7.88, null, "porcelain", ["o-main", "o-bed", "o-bath", "o-kit", "w-salon"]),
  ];

  m.foundations.footings = [{ id: "F1", code: "F1", l: of(1.2, "plan-table"), w: of(1.2, "plan-table"), h: of(0.5, "plan-table"), count: plan(6) }];
  const beam = (id: string, len: number) => ({ id, clearLength: plan(len), w: dflt(cfg.floor.beamWidth.value), d: dflt(cfg.floor.beamDepth.value) });
  m.beams = [beam("B1", 4.7), beam("B2", 4.7), beam("B3", 4.7), beam("B4", 4.7), beam("B5", 7.7), beam("B6", 7.7)];
  return m;
}
