import { groupKeys, type GroupKey } from "./types";
import type { SpaceType } from "./library";

export type { SpaceType };

/**
 * نموذج بيانات الحصر التقديري — كل معلومة تُدخل مرة واحدة هنا وتستخدمها كل المجموعات.
 * القيمة null تعني «لم تُدخل»: يستنتجها المحرك من بيانات أخرى أو بمعدل معلن، ويصنّف النتيجة بحسب ذلك.
 */

export type Num = number | null;

export type Floor = { id: string; name: string; area: Num; height: Num };

export type CustomItem = { id: string; name: string; unit: string; qty: Num };

/** فضاء من المخطط المعماري (مستخرج آلياً ثم مراجَع، أو مُدخل يدوياً) */
export type Space = {
  id: string;
  floorId: string;
  type: SpaceType;
  /** اسم الفضاء كما في المخطط (اختياري) */
  name: string;
  /** م */
  length: Num;
  width: Num;
  /** عدد الفضاءات المتطابقة (مثلاً غرفتا نوم بالأبعاد نفسها) */
  count: number;
  /** مصدر السطر: الاستخراج الآلي أو إدخال/تعديل المستخدم */
  source: "ai" | "user";
};

/** المخطط المعماري المرفوع — شرط لإصدار أي حصر */
export type PlanRef = { id: string; name: string; size: number; kind: "pdf" | "image" | "dwg" };

/** معلومات آخر استخراج آلي للفضاءات */
export type ExtractionInfo = { at: string; model: string; warnings: string[]; count: number };

export type TakeoffInput = {
  /** 2 = مسار «بمخططات محدودة»: المخطط المعماري وجدول الفضاءات أساس الحصر */
  v: 2;
  project: {
    name: string;
    owner: string;
    phone: string;
    governorate: string;
    location: string;
    type: "house";
    landArea: Num;
    frontage: Num;
    depth: Num;
  };
  floors: Floor[];
  plan: PlanRef | null;
  spaces: Space[];
  extraction: ExtractionInfo | null;
  /** تستخدمها: الصحيات والعزل والتكسية والمطابخ */
  rooms: { bathrooms: Num; kitchens: Num };
  groups: GroupKey[];
  structure: {
    foundation: "isolated" | "strip" | "raft" | "unknown";
    frame: "frame" | "bearing";
    columns: boolean;
    beams: boolean;
    slab: "solid" | "hordi" | "ribbed" | "other";
    slabOther: string;
    /** سماكة السقف الفعلية (سم) إن كانت معروفة */
    slabThickness: Num;
    stairs: boolean;
    roofStair: boolean;
    groundSlab: boolean;
    concrete: "ready" | "site";
  };
  masonry: {
    unit: "brick" | "block" | "thermostone";
    /** مؤرشف — كان يُستخدم في الإصدار الأول لتقدير الجدران الداخلية. صار الطول يُحسب من الفضاءات */
    /** سم */
    extThickness: number;
    intThickness: number;
    binder: "mortar" | "adhesive";
    partitions: "low" | "medium" | "high";
    parapet: boolean;
  };
  plaster: {
    internal: boolean;
    internalMaterial: "gypsum" | "cement";
    external: boolean;
    ceilings: boolean;
    ceilingMaterial: "gypsum" | "cement";
    /** سم — null = السماكة الافتراضية من المكتبة */
    intThickness: Num;
    extThickness: Num;
    ceilThickness: Num;
  };
  tiling: {
    floors: boolean;
    floorMaterial: "ceramic" | "porcelain";
    floorTile: string;
    laying: "adhesive" | "mortar";
    bathWalls: boolean;
    kitchenWalls: boolean;
    bathHeight: Num;
    kitchenHeight: Num;
    wallTile: string;
    stairs: boolean;
    stairsMaterial: "marble" | "granite" | "ceramic";
    skirting: boolean;
  };
  paint: { internal: boolean; external: boolean; putty: boolean; ceilings: boolean; primer: boolean; coats: number; puttyCoats: number };
  insulation: { roof: boolean; baths: boolean; tanks: boolean; system: "membrane" | "liquid" | "cementitious"; tankCount: Num; tankVolume: Num };
  openings: {
    extDoors: Num;
    intDoors: Num;
    windows: Num;
    extDoorW: Num;
    extDoorH: Num;
    intDoorW: Num;
    intDoorH: Num;
    windowW: Num;
    windowH: Num;
  };
  /** مؤرشف (الإصدار الأول): أعداد يدخلها المستخدم. في مسار المخططات المحدودة تُستنتج من الفضاءات ولا تُطلب */
  electrical: { lighting: Num; sockets: Num; power: Num; tv: Num; data: Num; cameras: Num; ac: Num; panels: Num };
  /** wc/basins/showers/roofTanks/geysers مؤرشفة (الإصدار الأول) — تُستنتج الآن من الفضاءات. الخيارات المتبقية تُسأل */
  plumbing: {
    wc: Num;
    basins: Num;
    showers: Num;
    roofTank: boolean;
    roofTanks: Num;
    geysers: Num;
    pump: boolean;
    drainage: "sewer" | "septic" | "unknown";
  };
  extras: {
    facade: boolean;
    facadeFinish: "stone" | "porcelain" | "cladding" | "marble" | "other";
    facadeOther: string;
    facadeArea: Num;
    balustrade: boolean;
    balustradeType: "iron" | "steel" | "glass" | "wood";
    gypsum: boolean;
    gypsumArea: Num;
    decor: boolean;
    decorNote: string;
    kitchens: boolean;
    kitchenLength: Num;
    custom: CustomItem[];
  };
};

/* ───────────── الخيارات (تسميات عربية) ───────────── */

export const options = {
  foundation: [
    ["isolated", "أسس منفصلة مع ميدات"],
    ["strip", "أسس شريطية"],
    ["raft", "حصيرة (رافت)"],
    ["unknown", "غير محدد"],
  ],
  frame: [
    ["frame", "هيكلي (أعمدة وجسور)"],
    ["bearing", "جدران حاملة"],
  ],
  slab: [
    ["solid", "مصمت"],
    ["hordi", "هوردي"],
    ["ribbed", "معصّب"],
    ["other", "نوع آخر"],
  ],
  concrete: [
    ["ready", "خرسانة جاهزة (معمل)"],
    ["site", "خلط في الموقع"],
  ],
  masonryUnit: [
    ["brick", "طابوق (جفقيم)"],
    ["block", "بلوك كونكريتي"],
    ["thermostone", "ثرمستون"],
  ],
  binder: [
    ["mortar", "مونة سمنت ورمل"],
    ["adhesive", "لاصق خاص"],
  ],
  spaceType: [
    ["reception", "استقبال"],
    ["living", "معيشة"],
    ["bedroom", "غرفة نوم"],
    ["kitchen", "مطبخ"],
    ["bathroom", "حمام / مرافق"],
    ["corridor", "ممر"],
    ["stairs", "درج"],
    ["garage", "كراج"],
    ["outdoor", "فضاء خارجي"],
    ["storage", "مخزن / خدمة"],
    ["other", "فضاء آخر"],
  ],
  partitions: [
    ["low", "قليلة (فراغات مفتوحة)"],
    ["medium", "متوسطة"],
    ["high", "كثيرة (غرف صغيرة متعددة)"],
  ],
  plasterMaterial: [
    ["gypsum", "جص"],
    ["cement", "سمنت ورمل"],
  ],
  floorMaterial: [
    ["porcelain", "بورسلين"],
    ["ceramic", "سيراميك"],
  ],
  floorTile: [
    ["60x60", "60×60 سم"],
    ["80x80", "80×80 سم"],
    ["120x60", "120×60 سم"],
    ["40x40", "40×40 سم"],
    ["30x30", "30×30 سم"],
  ],
  wallTile: [
    ["30x60", "30×60 سم"],
    ["25x40", "25×40 سم"],
    ["30x30", "30×30 سم"],
    ["60x120", "60×120 سم"],
  ],
  laying: [
    ["adhesive", "غراء"],
    ["mortar", "فرشة مونة"],
  ],
  stairsMaterial: [
    ["marble", "مرمر"],
    ["granite", "گرانيت"],
    ["ceramic", "سيراميك أو بورسلين"],
  ],
  insulation: [
    ["membrane", "رولات بيتومينية"],
    ["liquid", "عزل سائل"],
    ["cementitious", "عزل سمنتي"],
  ],
  drainage: [
    ["sewer", "شبكة مجاري عامة"],
    ["septic", "بئر (سبتك تانك)"],
    ["unknown", "غير محدد"],
  ],
  facadeFinish: [
    ["stone", "حجر"],
    ["porcelain", "بورسلين"],
    ["marble", "مرمر"],
    ["cladding", "كلادينج"],
    ["other", "أخرى"],
  ],
  balustrade: [
    ["iron", "حديد"],
    ["steel", "ستيل"],
    ["glass", "زجاج"],
    ["wood", "خشب"],
  ],
} as const satisfies Record<string, readonly (readonly [string, string])[]>;

export const labelOf = (list: readonly (readonly [string, string])[], v: string) => list.find(([k]) => k === v)?.[1] ?? v;

/** سماكات الجدران المتاحة (سم) حسب نوع الوحدة */
export const wallThickness: Record<TakeoffInput["masonry"]["unit"], { ext: number[]; int: number[] }> = {
  brick: { ext: [24, 36], int: [12, 24] },
  block: { ext: [20, 25, 30], int: [10, 15, 20] },
  thermostone: { ext: [20, 25, 30], int: [10, 15, 20] },
};

export const floorName = (i: number) => ["الطابق الأرضي", "الطابق الأول", "الطابق الثاني", "الطابق الثالث", "الطابق الرابع", "الطابق الخامس"][i] ?? `الطابق ${i}`;

export const MAX_FLOORS = 8;
export const MAX_CUSTOM = 30;
export const MAX_SPACES = 150;

const uid = () => Math.random().toString(36).slice(2, 10);
export const newFloor = (i: number): Floor => ({ id: uid(), name: floorName(i), area: null, height: 3.2 });
export const newCustom = (): CustomItem => ({ id: uid(), name: "", unit: "عدد", qty: null });
export const newSpace = (floorId: string, type: SpaceType = "bedroom"): Space => ({ id: uid(), floorId, type, name: "", length: null, width: null, count: 1, source: "user" });
export const spaceArea = (s: Space) => (s.length && s.width ? s.length * s.width * s.count : 0);

export function defaultInput(): TakeoffInput {
  return {
    v: 2,
    project: { name: "", owner: "", phone: "", governorate: "", location: "", type: "house", landArea: null, frontage: null, depth: null },
    floors: [{ id: "floor-0", name: floorName(0), area: null, height: 3.2 }],
    plan: null,
    spaces: [],
    extraction: null,
    rooms: { bathrooms: null, kitchens: 1 },
    groups: [...groupKeys],
    structure: {
      foundation: "isolated",
      frame: "frame",
      columns: true,
      beams: true,
      slab: "solid",
      slabOther: "",
      slabThickness: null,
      stairs: true,
      roofStair: true,
      groundSlab: true,
      concrete: "ready",
    },
    masonry: { unit: "brick", extThickness: 24, intThickness: 12, binder: "mortar", partitions: "medium", parapet: true },
    plaster: { internal: true, internalMaterial: "gypsum", external: true, ceilings: true, ceilingMaterial: "gypsum", intThickness: null, extThickness: null, ceilThickness: null },
    tiling: {
      floors: true,
      floorMaterial: "porcelain",
      floorTile: "60x60",
      laying: "adhesive",
      bathWalls: true,
      kitchenWalls: true,
      bathHeight: 2.4,
      kitchenHeight: 0.9,
      wallTile: "30x60",
      stairs: true,
      stairsMaterial: "marble",
      skirting: true,
    },
    paint: { internal: true, external: true, putty: true, ceilings: true, primer: true, coats: 2, puttyCoats: 2 },
    insulation: { roof: true, baths: true, tanks: false, system: "membrane", tankCount: null, tankVolume: null },
    openings: { extDoors: null, intDoors: null, windows: null, extDoorW: null, extDoorH: null, intDoorW: null, intDoorH: null, windowW: null, windowH: null },
    electrical: { lighting: null, sockets: null, power: null, tv: null, data: null, cameras: null, ac: null, panels: null },
    plumbing: { wc: null, basins: null, showers: null, roofTank: true, roofTanks: null, geysers: null, pump: true, drainage: "sewer" },
    extras: {
      facade: false,
      facadeFinish: "stone",
      facadeOther: "",
      facadeArea: null,
      balustrade: false,
      balustradeType: "iron",
      gypsum: false,
      gypsumArea: null,
      decor: false,
      decorNote: "",
      kitchens: false,
      kitchenLength: null,
      custom: [],
    },
  };
}

/* ───────────── التنظيف (البيانات القادمة من المتصفح غير موثوقة) ───────────── */

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const pick = <T extends string>(v: unknown, list: readonly (readonly [T, string])[], d: T): T => (list.some(([k]) => k === v) ? (v as T) : d);
const num = (v: unknown, min: number, max: number): Num => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
};
const int = (v: unknown, min: number, max: number): Num => {
  const n = num(v, min, max);
  return n === null ? null : Math.round(n);
};

export function normalizeInput(raw: unknown): TakeoffInput {
  const d = defaultInput();
  const r = obj(raw);
  const pr = obj(r.project);
  const floorsRaw = Array.isArray(r.floors) ? r.floors.slice(0, MAX_FLOORS) : [];
  const floors = floorsRaw.map((f, i) => {
    const o = obj(f);
    return { id: str(o.id, 20) || uid(), name: str(o.name, 60) || floorName(i), area: num(o.area, 1, 100_000), height: num(o.height, 2, 10) };
  });
  const st = obj(r.structure);
  const ms = obj(r.masonry);
  const pl = obj(r.plaster);
  const tl = obj(r.tiling);
  const pt = obj(r.paint);
  const ins = obj(r.insulation);
  const op = obj(r.openings);
  const el = obj(r.electrical);
  const pb = obj(r.plumbing);
  const ex = obj(r.extras);
  const unit = pick(ms.unit, options.masonryUnit, d.masonry.unit);
  const thick = wallThickness[unit];
  const tile = (v: unknown, list: readonly (readonly [string, string])[], def: string) => (list.some(([k]) => k === v) ? (v as string) : def);

  const floorIds = new Set((floors.length ? floors : d.floors).map((f) => f.id));
  const pl0 = obj(r.plan);
  const planId = str(pl0.id, 40);
  const ex0 = r.extraction ? obj(r.extraction) : null;

  return {
    v: 2,
    plan: /^[0-9a-f-]{36}$/i.test(planId)
      ? { id: planId, name: str(pl0.name, 180) || "مخطط معماري", size: num(pl0.size, 0, 1e9) ?? 0, kind: pick(pl0.kind, [["pdf", ""], ["image", ""], ["dwg", ""]] as const, "pdf") }
      : null,
    spaces: (Array.isArray(r.spaces) ? r.spaces.slice(0, MAX_SPACES) : [])
      .map((x) => {
        const o = obj(x);
        return {
          id: str(o.id, 20) || uid(),
          floorId: str(o.floorId, 20),
          type: pick(o.type, options.spaceType, "other"),
          name: str(o.name, 80),
          length: num(o.length, 0.3, 200),
          width: num(o.width, 0.3, 200),
          count: int(o.count, 1, 50) ?? 1,
          source: o.source === "ai" ? ("ai" as const) : ("user" as const),
        };
      })
      .filter((x) => floorIds.has(x.floorId)),
    extraction: ex0
      ? {
          at: str(ex0.at, 40),
          model: str(ex0.model, 60),
          warnings: (Array.isArray(ex0.warnings) ? ex0.warnings : []).slice(0, 20).map((w) => str(w, 400)).filter(Boolean),
          count: int(ex0.count, 0, 1000) ?? 0,
        }
      : null,
    project: {
      name: str(pr.name, 150),
      owner: str(pr.owner, 120),
      phone: str(pr.phone, 30),
      governorate: str(pr.governorate, 40),
      location: str(pr.location, 300),
      type: "house",
      landArea: num(pr.landArea, 1, 1_000_000),
      frontage: num(pr.frontage, 1, 10_000),
      depth: num(pr.depth, 1, 10_000),
    },
    floors: floors.length ? floors : d.floors,
    rooms: { bathrooms: int(obj(r.rooms).bathrooms, 0, 100), kitchens: int(obj(r.rooms).kitchens, 0, 20) },
    groups: Array.isArray(r.groups) ? groupKeys.filter((g) => (r.groups as unknown[]).includes(g)) : d.groups,
    structure: {
      foundation: pick(st.foundation, options.foundation, d.structure.foundation),
      frame: pick(st.frame, options.frame, d.structure.frame),
      columns: bool(st.columns, true),
      beams: bool(st.beams, true),
      slab: pick(st.slab, options.slab, d.structure.slab),
      slabOther: str(st.slabOther, 200),
      slabThickness: num(st.slabThickness, 8, 80),
      stairs: bool(st.stairs, true),
      roofStair: bool(st.roofStair, true),
      groundSlab: bool(st.groundSlab, true),
      concrete: pick(st.concrete, options.concrete, d.structure.concrete),
    },
    masonry: {
      unit,
      extThickness: thick.ext.includes(Number(ms.extThickness)) ? Number(ms.extThickness) : thick.ext[0],
      intThickness: thick.int.includes(Number(ms.intThickness)) ? Number(ms.intThickness) : thick.int[0],
      binder: unit === "thermostone" ? pick(ms.binder, options.binder, "adhesive") : "mortar",
      partitions: pick(ms.partitions, options.partitions, d.masonry.partitions),
      parapet: bool(ms.parapet, true),
    },
    plaster: {
      internal: bool(pl.internal, true),
      internalMaterial: pick(pl.internalMaterial, options.plasterMaterial, "gypsum"),
      external: bool(pl.external, true),
      ceilings: bool(pl.ceilings, true),
      ceilingMaterial: pick(pl.ceilingMaterial, options.plasterMaterial, "gypsum"),
      intThickness: num(pl.intThickness, 0.5, 5),
      extThickness: num(pl.extThickness, 0.5, 6),
      ceilThickness: num(pl.ceilThickness, 0.5, 5),
    },
    tiling: {
      floors: bool(tl.floors, true),
      floorMaterial: pick(tl.floorMaterial, options.floorMaterial, "porcelain"),
      floorTile: tile(tl.floorTile, options.floorTile, "60x60"),
      laying: pick(tl.laying, options.laying, "adhesive"),
      bathWalls: bool(tl.bathWalls, true),
      kitchenWalls: bool(tl.kitchenWalls, true),
      bathHeight: num(tl.bathHeight, 0.3, 4),
      kitchenHeight: num(tl.kitchenHeight, 0.3, 4),
      wallTile: tile(tl.wallTile, options.wallTile, "30x60"),
      stairs: bool(tl.stairs, true),
      stairsMaterial: pick(tl.stairsMaterial, options.stairsMaterial, "marble"),
      skirting: bool(tl.skirting, true),
    },
    paint: {
      internal: bool(pt.internal, true),
      external: bool(pt.external, true),
      putty: bool(pt.putty, true),
      ceilings: bool(pt.ceilings, true),
      primer: bool(pt.primer, true),
      coats: int(pt.coats, 1, 5) ?? 2,
      puttyCoats: int(pt.puttyCoats, 1, 4) ?? 2,
    },
    insulation: {
      roof: bool(ins.roof, true),
      baths: bool(ins.baths, true),
      tanks: bool(ins.tanks, false),
      system: pick(ins.system, options.insulation, "membrane"),
      tankCount: int(ins.tankCount, 0, 20),
      tankVolume: num(ins.tankVolume, 0.5, 500),
    },
    openings: {
      extDoors: int(op.extDoors, 0, 100),
      intDoors: int(op.intDoors, 0, 300),
      windows: int(op.windows, 0, 300),
      extDoorW: num(op.extDoorW, 0.5, 8),
      extDoorH: num(op.extDoorH, 1.5, 6),
      intDoorW: num(op.intDoorW, 0.5, 4),
      intDoorH: num(op.intDoorH, 1.5, 5),
      windowW: num(op.windowW, 0.2, 10),
      windowH: num(op.windowH, 0.2, 5),
    },
    electrical: {
      lighting: int(el.lighting, 0, 5000),
      sockets: int(el.sockets, 0, 5000),
      power: int(el.power, 0, 1000),
      tv: int(el.tv, 0, 500),
      data: int(el.data, 0, 500),
      cameras: int(el.cameras, 0, 500),
      ac: int(el.ac, 0, 500),
      panels: int(el.panels, 0, 50),
    },
    plumbing: {
      wc: int(pb.wc, 0, 200),
      basins: int(pb.basins, 0, 200),
      showers: int(pb.showers, 0, 200),
      roofTank: bool(pb.roofTank, true),
      roofTanks: int(pb.roofTanks, 0, 20),
      geysers: int(pb.geysers, 0, 50),
      pump: bool(pb.pump, true),
      drainage: pick(pb.drainage, options.drainage, "sewer"),
    },
    extras: {
      facade: bool(ex.facade, false),
      facadeFinish: pick(ex.facadeFinish, options.facadeFinish, "stone"),
      facadeOther: str(ex.facadeOther, 120),
      facadeArea: num(ex.facadeArea, 1, 100_000),
      balustrade: bool(ex.balustrade, false),
      balustradeType: pick(ex.balustradeType, options.balustrade, "iron"),
      gypsum: bool(ex.gypsum, false),
      gypsumArea: num(ex.gypsumArea, 1, 100_000),
      decor: bool(ex.decor, false),
      decorNote: str(ex.decorNote, 500),
      kitchens: bool(ex.kitchens, false),
      kitchenLength: num(ex.kitchenLength, 0.5, 500),
      custom: (Array.isArray(ex.custom) ? ex.custom.slice(0, MAX_CUSTOM) : []).map((c) => {
        const o = obj(c);
        return { id: str(o.id, 20) || uid(), name: str(o.name, 150), unit: str(o.unit, 20) || "عدد", qty: num(o.qty, 0, 10_000_000) };
      }),
    },
  };
}

/* ───────────── التحقق قبل إصدار التقرير ───────────── */

export type InputIssue = { path: string; message: string };

export function validateInput(d: TakeoffInput, opts: { forIssue: boolean }): InputIssue[] {
  const issues: InputIssue[] = [];
  if (opts.forIssue) {
    if (!d.project.name) issues.push({ path: "project.name", message: "أدخل اسم المشروع." });
    if (!d.project.owner) issues.push({ path: "project.owner", message: "أدخل اسم صاحب المشروع." });
    if (!/^0?7\d{9}$/.test(d.project.phone.replace(/[\s-]/g, "").replace(/^\+?964/, "0"))) issues.push({ path: "project.phone", message: "أدخل رقم هاتف عراقي صحيح (07xxxxxxxxx)." });
    if (!d.project.governorate) issues.push({ path: "project.governorate", message: "اختر المحافظة." });
  }
  if (!d.floors.length) issues.push({ path: "floors", message: "أضف طابقاً واحداً على الأقل." });
  d.floors.forEach((f, i) => {
    if (f.area === null) issues.push({ path: `floors.${i}.area`, message: `أدخل مساحة ${f.name}.` });
    if (f.height === null) issues.push({ path: `floors.${i}.height`, message: `أدخل ارتفاع ${f.name}.` });
  });
  if (!d.plan) issues.push({ path: "plan", message: "ارفع المخطط المعماري — لا يُصدر حصر بدونه." });
  if (!d.spaces.length) issues.push({ path: "spaces", message: "جدول الفضاءات فارغ: استخرجه من المخطط المعماري أو أدخله يدوياً." });
  d.spaces.forEach((x, i) => {
    if (x.length === null || x.width === null) issues.push({ path: `spaces.${i}.dims`, message: "أدخل طول وعرض الفضاء." });
  });
  if (d.spaces.length)
    d.floors.forEach((f) => {
      if (!d.spaces.some((x) => x.floorId === f.id)) issues.push({ path: `spaces.floor.${f.id}`, message: `لا توجد فضاءات لـ«${f.name}» في الجدول.` });
    });
  if (!d.groups.length) issues.push({ path: "groups", message: "اختر مجموعة حصر واحدة على الأقل." });
  if (d.groups.includes("extras")) {
    d.extras.custom.forEach((c, i) => {
      if (!c.name && c.qty !== null) issues.push({ path: `extras.custom.${i}.name`, message: "اكتب اسم العمل الإضافي." });
    });
  }
  return issues;
}

export const totalArea = (d: TakeoffInput) => d.floors.reduce((s, f) => s + (f.area ?? 0), 0);
