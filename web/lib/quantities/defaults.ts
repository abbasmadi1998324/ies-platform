import type { QConfig } from "@/config/quantities";
import type { Masonry, OpeningRole, OpeningType, QModel, V, WallKind } from "./model";

/**
 * القيم الافتراضية لمعلومات المشروع، مأخوذة من الإعدادات وموسومة «افتراضية».
 * تملأ نموذج «المعلومات الناقصة»، والمستخدم يؤكدها أو يعدّلها فيصبح مصدرها «أدخلها المستخدم».
 */

export const dflt = <T>(v: T): V<T> => ({ v, src: "default", conf: null });

export function openingDefaults(type: OpeningType, role: OpeningRole, cfg: QConfig): { height: V; sill: V } {
  const o = cfg.openings;
  if (type === "window") {
    return role === "bath" ? { height: dflt(o.bathWindowHeight.value), sill: dflt(o.bathWindowSill.value) } : { height: dflt(o.windowHeight.value), sill: dflt(o.windowSill.value) };
  }
  if (type === "opening") return { height: dflt(o.openingHeight.value), sill: dflt(0) };
  return { height: dflt(role === "main" ? o.mainDoorHeight.value : o.doorHeight.value), sill: dflt(0) };
}

/** الجدار الخارجي تحت جسر افتراضياً والداخلي لا (قرار صاحب المشروع)، وتُوسم القيمة «افتراضية» */
export function wallDefaults(kind: WallKind, material: Masonry, cfg: QConfig): { t: V; underBeam: V<boolean> } {
  const w = cfg.walls;
  const t = material === "block" ? w.block.value : kind === "external" ? w.external.value : w.internal.value;
  return { t: dflt(t), underBeam: dflt(kind === "external") };
}

export function floorDefaults(cfg: QConfig): QModel["floor"] {
  return { height: dflt(cfg.floor.height.value), slab: dflt(cfg.floor.slab.value), beamDepth: dflt(cfg.floor.beamDepth.value), count: dflt(1) };
}

export function emptyModel(name: string, cfg: QConfig): QModel {
  return {
    v: 1,
    name,
    floor: floorDefaults(cfg),
    footprint: null,
    walls: [],
    openings: [],
    columns: [],
    rooms: [],
    foundations: { type: dflt("isolated"), depth: dflt(cfg.earth.excavationDepth.value), footings: [], strips: [], raft: null, belowGradeMasonry: dflt(0) },
    beams: [],
    slabVoids: [],
    stairs: [],
    rebarSchedules: {},
    fence: null,
    readyMix: dflt(false),
    claddingArea: dflt(0),
  };
}
