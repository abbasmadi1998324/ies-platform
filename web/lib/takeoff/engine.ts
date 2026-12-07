import { RateBook, type Rate } from "./rates";
import { add, cm, fmt, material, round, sum, type Ctx } from "./core";
import { labelOf, options, type TakeoffInput } from "./input";
import { analyzeSpaces, breakdownOf, electricalFromSpaces, plumbingFromSpaces, spaceGeometry, wetAverages, type SpaceGeo } from "./services";
import {
  groupTitles,
  q,
  units,
  weakest,
  type Basis,
  type DerivedValue,
  type GroupKey,
  type MaterialLine,
  type MaterialSummary,
  type Q,
  type TakeoffResult,
  type Unit,
} from "./types";

/**
 * محرك الحصر التقديري.
 * 1) يبني «النموذج المشترك» (المحيط، الجدران، السقوف، الفتحات...) من بيانات المشروع مرة واحدة.
 * 2) كل مجموعة تقرأ من النموذج المشترك ومن مكتبة المعدلات فقط — لا تكرار للمدخلات ولا أرقام ثابتة هنا.
 * 3) كل نتيجة تحمل مصدرها (أبعاد فعلية / مشتقة / تقديرية / غير محسوبة) — والأضعف هو الذي يحكم.
 * الدالة نقية: نفس المدخلات + نفس المعدلات = نفس النتائج، فتُعاد عند كل تعديل في المتصفح.
 */

/** 2.0.0: الجدران الداخلية والكهرباء والصحيات والفتحات من فضاءات المخطط المعماري (الإصدار الأول في archive/engine-v1.ts) */
export const ENGINE_VERSION = "2.0.0";

/* ───────────── أدوات مساعدة (core.ts) ───────────── */

/** مكونات الخرسانة: جاهزة أو خلطة موقعية بطريقة الحجم الجاف */
function concreteMaterials(ctx: Ctx, volume: number, basis: Basis, lean = false): { materials: MaterialLine[]; rates: string[] } {
  if (ctx.d.structure.concrete === "ready") {
    const key = "mix.concrete.ready";
    return { materials: [material(lean ? "concrete_ready_lean" : "concrete_ready", lean ? "خرسانة جاهزة (نظافة)" : "خرسانة جاهزة", units.m3, volume, ctx.R.waste(key), basis)], rates: [key] };
  }
  const key = lean ? "mix.concrete.lean" : "mix.concrete.structural";
  return { materials: mixMaterials(ctx, key, volume, basis), rates: [key] };
}

function mixMaterials(ctx: Ctx, key: string, volume: number, basis: Basis): MaterialLine[] {
  const { R } = ctx;
  const c = R.p(key, "cement");
  const s = R.p(key, "sand");
  const g = R.opt(key, "gravel") ?? 0;
  const dry = volume * R.p(key, "dry_factor");
  const parts = c + s + g;
  const w = R.waste(key);
  const cementBags = ((dry * c) / parts) * (R.p(key, "cement_density") / R.p(key, "bag_kg"));
  const out = [material("cement", "سمنت", units.bag, cementBags, w, basis), material("sand", "رمل", units.m3, (dry * s) / parts, w, basis)];
  if (g) out.push(material("gravel", "حصى", units.m3, (dry * g) / parts, w, basis));
  return out;
}

function steel(ctx: Ctx, key: string, volume: number, basis: Basis): MaterialLine {
  return material("steel", "حديد تسليح", units.kg, volume * ctx.R.p(key, "kg_per_m3"), ctx.R.waste(key), weakest(basis, "estimated"));
}

const tileArea = (size: string) => {
  const [a, b] = size.split("x").map(Number);
  return cm(a) * cm(b);
};

/* ───────────── النموذج المشترك ───────────── */

type FloorGeo = { name: string; area: number; height: number; a: number; b: number; perimeter: number; clear: number; intLen: number; footprint: number; net: number };

export type Model = {
  floors: FloorGeo[];
  shapeBasis: Basis;
  total: Q;
  ground: Q;
  groundDims: { a: number; b: number };
  roof: Q;
  parapetLen: Q;
  slabT: Q;
  extLen: Q;
  intLen: Q;
  extWallNet: Q;
  intWallNet: Q;
  parapetArea: Q;
  ceiling: Q;
  netFloor: Q;
  heights: Q;
  flights: number;
  openings: {
    extDoors: Q;
    intDoors: Q;
    windows: Q;
    extDoor: { w: number; h: number; b: Basis };
    intDoor: { w: number; h: number; b: Basis };
    window: { w: number; h: number; b: Basis };
  };
  baths: Q | null;
  kitchens: Q | null;
  /** فضاءات المخطط المعماري */
  spaces: SpaceGeo[];
  /** متوسط محيط ومساحة الحمام من الفضاءات الفعلية (بدل الحمام النموذجي) */
  bathAvg: { perimeter: number; floor: number } | null;
};

function buildModel(ctx: Ctx): Model | null {
  const { d, R } = ctx;
  const valid = d.floors.filter((f) => f.area && f.height);
  if (!valid.length || valid.length !== d.floors.length) return null;

  // شكل البناء: مستطيل بنسبة أبعاد الأرض إن عُرفت، وإلا مربع تقريبي
  const hasDims = !!(d.project.frontage && d.project.depth);
  const ratio = hasDims ? d.project.frontage! / d.project.depth! : 1;
  const shapeBasis: Basis = hasDims ? "derived" : "estimated";
  if (hasDims) ctx.assumptions.add("شكل كل طابق مستطيل بنسبة عرض الأرض إلى عمقها، ومحيطه يمثل طول الجدران الخارجية.");
  else {
    ctx.assumptions.add("لم يُدخل عرض وعمق الأرض: اعتُبر شكل كل طابق مربعاً تقريبياً لحساب المحيط والجدران الخارجية.");
    ctx.missing.add("عرض الواجهة وعمق الأرض — لاشتقاق محيط البناء وأطوال الجدران الخارجية بدقة أعلى.");
  }

  // سماكة السقف: الفعلية إن أُدخلت، وإلا من المكتبة حسب نوع السقف
  const slabKey = d.structure.slab === "hordi" ? "struct.slab.hordi" : d.structure.slab === "ribbed" ? "struct.slab.ribbed" : "struct.slab.solid";
  const slabT: Q = d.structure.slabThickness ? q(cm(d.structure.slabThickness), "measured") : q(R.p(slabKey, "thickness_m"), "estimated");
  if (!d.structure.slabThickness) ctx.missing.add("سماكة السقف الفعلية — تؤثر في صافي ارتفاع الجدران وخرسانة السقف.");
  ctx.assumptions.add("ارتفاع الطابق يُقاس من أرضية الطابق إلى أرضية الطابق الذي فوقه؛ صافي ارتفاع الجدار = ارتفاع الطابق − سماكة السقف.");

  const tExt = cm(d.masonry.extThickness);
  const tInt = cm(d.masonry.intThickness);
  const base = valid.map((f) => {
    const area = f.area!;
    const a = Math.sqrt(area * ratio);
    const b = area / a;
    return { name: f.name, area, height: f.height!, a, b, perimeter: 2 * (a + b), clear: Math.max(0.5, f.height! - slabT.v) };
  });

  // الجدران الداخلية من فضاءات المخطط: كل جدار داخلي يفصل فضاءين فيُحسب مرتين في محيطاتها،
  // والجدار الخارجي مرة واحدة ⇐ الطول الداخلي = (Σ محيطات الفضاءات − المحيط الخارجي) ÷ 2
  const spaces = spaceGeometry(d, base);
  if (!spaces.length) ctx.missing.add("جدول الفضاءات من المخطط المعماري — أساس الجدران الداخلية والكهرباء والصحيات والفتحات.");
  else ctx.assumptions.add("الجدران الداخلية محسوبة من فضاءات المخطط: (مجموع محيطات الفضاءات الداخلية − المحيط الخارجي للطابق) ÷ 2.");
  const floors: FloorGeo[] = base.map((f, i) => {
    const inner = spaces.filter((x) => x.floorIdx === i && x.type !== "outdoor");
    const covered = sum(inner.map((x) => x.area * x.n));
    if (spaces.length && inner.length && (covered < f.area * 0.6 || covered > f.area * 1.1))
      ctx.missing.add(`مساحات فضاءات «${f.name}» (${fmt(covered, 0)} م²) لا تتطابق مع مساحة البناء (${fmt(f.area, 0)} م²) — راجع جدول الفضاءات.`);
    const intLen = Math.max(0, (sum(inner.map((x) => x.perim * x.n)) - f.perimeter) / 2);
    const footprint = f.perimeter * tExt + intLen * tInt;
    return { ...f, intLen, footprint, net: Math.max(0, f.area - footprint) };
  });

  const total = sum(floors.map((f) => f.area));
  const roof = sum(floors.map((f, i) => Math.max(0, f.area - (floors[i + 1]?.area ?? 0))));
  const parapetLen = sum(floors.map((f, i) => (f.area > (floors[i + 1]?.area ?? 0) ? f.perimeter : 0)));
  if (floors.some((f, i) => i < floors.length - 1 && f.area > floors[i + 1].area)) {
    ctx.assumptions.add("الأسطح المكشوفة للطوابق الأوسع من الطابق الذي فوقها حُسبت سطحاً (للعزل والستارة).");
  }

  // الفتحات: تُستخدم في خصم الجدران وفي مجموعة الأبواب والشبابيك
  const o = d.openings;
  const cnt = (v: number | null, est: () => number): Q => (v !== null ? q(v, "measured") : q(est(), "estimated"));
  const extDoors = cnt(o.extDoors, () => R.p("openings.estimate", "ext_doors"));
  // من الفضاءات إن وُجدت (أبواب وشبابيك كل نوع فضاء من المكتبة)، وإلا من مساحة البناء
  const fromSpaces = (param: string): Q | null => (spaces.length ? q(sum(spaces.map((x) => (R.opt(`space.${x.type}`, param) ?? 0) * x.n)), "derived") : null);
  const intDoors = o.intDoors !== null ? q(o.intDoors, "measured") : (fromSpaces("doors") ?? q(Math.round((total / 100) * R.p("openings.estimate", "int_doors_per_100m2")), "estimated"));
  const windows = o.windows !== null ? q(o.windows, "measured") : (fromSpaces("windows") ?? q(Math.round((total / 100) * R.p("openings.estimate", "windows_per_100m2")), "estimated"));
  const size = (w: number | null, h: number | null, kw: string, kh: string) =>
    w !== null && h !== null ? { w, h, b: "measured" as Basis } : { w: w ?? R.p("openings.sizes", kw), h: h ?? R.p("openings.sizes", kh), b: "estimated" as Basis };
  const extDoor = size(o.extDoorW, o.extDoorH, "ext_door_w", "ext_door_h");
  const intDoor = size(o.intDoorW, o.intDoorH, "int_door_w", "int_door_h");
  const window = size(o.windowW, o.windowH, "window_w", "window_h");
  if (!spaces.length && (o.extDoors === null || o.intDoors === null || o.windows === null)) ctx.missing.add("أعداد الأبواب والشبابيك — قُدّرت من مساحة البناء لخصمها من الجدران.");
  else if (spaces.length && o.extDoors === null) ctx.missing.add("عدد الأبواب الخارجية وأبعاد الفتحات الفعلية — اعتُمدت قيم نموذجية.");

  const extOpen = extDoors.v * extDoor.w * extDoor.h + windows.v * window.w * window.h;
  const intOpen = intDoors.v * intDoor.w * intDoor.h;
  const openB = weakest(extDoors.b, windows.b, extDoor.b, window.b);

  const extGross = sum(floors.map((f) => f.perimeter * f.clear));
  const intGross = sum(floors.map((f) => f.intLen * f.clear));
  const countOf = (type: string) => sum(spaces.filter((x) => x.type === type).map((x) => x.n));
  const wallB = weakest(shapeBasis, slabT.b);
  const parapetH = d.masonry.parapet ? R.p("masonry.parapet", "height_m") : 0;

  const stairsFlights = d.structure.stairs ? floors.length - 1 + (d.structure.roofStair ? 1 : 0) : 0;

  return {
    floors,
    shapeBasis,
    total: q(total, "measured"),
    ground: q(floors[0].area, "measured"),
    groundDims: { a: floors[0].a, b: floors[0].b },
    roof: q(roof, "derived"),
    parapetLen: q(parapetLen, shapeBasis),
    slabT,
    extLen: q(sum(floors.map((f) => f.perimeter)), shapeBasis),
    intLen: q(sum(floors.map((f) => f.intLen)), spaces.length ? "derived" : "unavailable"),
    extWallNet: q(Math.max(0, extGross - extOpen), weakest(wallB, openB)),
    intWallNet: q(Math.max(0, intGross - intOpen), spaces.length ? weakest("derived", intDoors.b) : "unavailable"),
    parapetArea: q(parapetLen * parapetH, weakest(shapeBasis, "estimated")),
    ceiling: q(sum(floors.map((f) => f.net)), "estimated"),
    netFloor: q(sum(floors.map((f) => f.net)), "estimated"),
    heights: q(sum(floors.map((f) => f.height)), "measured"),
    flights: stairsFlights,
    openings: { extDoors, intDoors, windows, extDoor, intDoor, window },
    // عدد الحمامات والمطابخ من الفضاءات (لا يُطلب من المستخدم في مسار المخططات المحدودة)
    baths: spaces.length ? q(countOf("bathroom"), "derived") : d.rooms.bathrooms === null ? null : q(d.rooms.bathrooms, "measured"),
    kitchens: spaces.length ? q(countOf("kitchen"), "derived") : d.rooms.kitchens === null ? null : q(d.rooms.kitchens, "measured"),
    spaces,
    bathAvg: wetAverages(spaces),
  };
}

/* ───────────── المجموعات ───────────── */

function structure(ctx: Ctx, m: Model) {
  const { d, R } = ctx;
  const g: GroupKey = "structure";
  const s = d.structure;
  const ground = m.ground.v;
  const concreteNote = s.concrete === "ready" ? "خرسانة جاهزة: مكونات الخلطة مسؤولية المعمل." : "خلط موقعي بخلطة مرجعية محددة في المكتبة.";

  const concreteItem = (id: string, title: string, vol: Q, steelKey: string | null, method: string, rates: string[], assumptions: string[] = []) => {
    const c = concreteMaterials(ctx, vol.v, vol.b);
    add(ctx, {
      id,
      group: g,
      title,
      unit: units.m3,
      q: vol,
      method,
      rates: [...rates, ...c.rates, ...(steelKey ? [steelKey] : [])],
      assumptions: [...assumptions, concreteNote],
      materials: [...c.materials, ...(steelKey ? [steel(ctx, steelKey, vol.v, vol.b)] : [])],
    });
  };

  // الأسس وخرسانة النظافة
  if (s.foundation === "unknown") {
    add(ctx, { id: "structure.foundation", group: g, title: "خرسانة الأسس", unit: units.m3, q: null, method: "يتطلب تحديد نوع الأساس.", missing: "نوع الأساس (منفصلة، شريطية، حصيرة) أو مخطط الأسس." });
  } else {
    let vol: Q;
    let blindArea: number;
    let method: string;
    let fKey: string;
    if (s.foundation === "raft") {
      fKey = "struct.found.raft";
      const pj = R.p(fKey, "projection_m");
      const area = (m.groundDims.a + 2 * pj) * (m.groundDims.b + 2 * pj);
      vol = q(area * R.p(fKey, "thickness_m"), weakest(m.shapeBasis, "estimated"));
      blindArea = area;
      method = `(طول الأرضي + 2×${fmt(pj)}) × (عرضه + 2×${fmt(pj)}) × سماكة ${fmt(R.p(fKey, "thickness_m"))} م`;
    } else {
      fKey = s.foundation === "isolated" ? "struct.found.isolated" : "struct.found.strip";
      vol = q(ground * R.p(fKey, "m3_per_m2"), "estimated");
      blindArea = ground * R.p("struct.blinding", s.foundation === "isolated" ? "ratio_isolated" : "ratio_strip");
      method = `مساحة الطابق الأرضي ${fmt(ground)} م² × ${fmt(R.p(fKey, "m3_per_m2"), 3)} م³/م²`;
    }
    const bt = R.p("struct.blinding", "thickness_m");
    const blind = q(blindArea * bt, "estimated");
    const bc = concreteMaterials(ctx, blind.v, blind.b, true);
    add(ctx, {
      id: "structure.blinding",
      group: g,
      title: "خرسانة النظافة تحت الأسس",
      unit: units.m3,
      q: blind,
      method: `مساحة الأسس ${fmt(blindArea)} م² × ${fmt(bt)} م`,
      rates: ["struct.blinding", ...bc.rates],
      materials: bc.materials,
    });
    concreteItem("structure.foundation", `خرسانة الأسس — ${labelOf(options.foundation, s.foundation)}`, vol, s.foundation === "raft" ? "steel.raft" : "steel.foundation", method, [fKey], [
      "حجم الأسس تقديري ولا يغني عن التصميم الإنشائي وتقرير التربة.",
    ]);
  }

  if (s.groundSlab) {
    const t = R.p("struct.slab_on_grade", "thickness_m");
    const vol = q(m.ground.v * t, "estimated");
    const c = concreteMaterials(ctx, vol.v, vol.b);
    add(ctx, {
      id: "structure.ground_slab",
      group: g,
      title: "أرضية خرسانية للطابق الأرضي",
      unit: units.m3,
      q: vol,
      method: `مساحة الأرضي ${fmt(ground)} م² × ${fmt(t)} م`,
      rates: ["struct.slab_on_grade", "steel.slab_on_grade", ...c.rates],
      materials: [...c.materials, material("steel", "حديد تسليح", units.kg, ground * R.p("steel.slab_on_grade", "kg_per_m2"), R.waste("steel.slab_on_grade"), "estimated")],
    });
  }

  if (s.columns) {
    const ref = R.p("struct.columns", "ref_height_m");
    const rate = R.p("struct.columns", "m3_per_m2");
    const vol = q(sum(m.floors.map((f) => f.area * rate * (f.height / ref))), "estimated");
    concreteItem("structure.columns", "خرسانة الأعمدة", vol, "steel.column", `Σ (مساحة الطابق × ${fmt(rate, 3)} × ارتفاعه ÷ ${fmt(ref)})`, ["struct.columns"]);
  }

  const slabArea = m.total.v;
  if (s.beams) {
    const rate = R.p("struct.beams", "m3_per_m2");
    concreteItem("structure.beams", "خرسانة الجسور", q(slabArea * rate, "estimated"), "steel.beam", `مساحة السقوف ${fmt(slabArea)} م² × ${fmt(rate, 3)} م³/م²`, ["struct.beams"]);
  }

  // السقوف: سقف فوق كل طابق بمساحته
  if (s.slab === "other") {
    add(ctx, {
      id: "structure.slabs",
      group: g,
      title: `خرسانة السقوف${s.slabOther ? ` — ${s.slabOther}` : ""}`,
      unit: units.m3,
      q: null,
      method: "نوع السقف غير مدعوم في الحساب التقديري.",
      missing: "تفاصيل السقف (النوع والسماكة والمقاطع) أو المخطط الإنشائي للسقوف.",
    });
  } else if (s.slab === "solid") {
    const key = "struct.slab.solid";
    const vol = q(slabArea * m.slabT.v, m.slabT.b === "measured" ? "measured" : "estimated");
    concreteItem("structure.slabs", "خرسانة السقوف — مصمت", vol, "steel.slab_solid", `مساحة السقوف ${fmt(slabArea)} م² × سماكة ${fmt(m.slabT.v)} م`, [key]);
  } else {
    const key = s.slab === "hordi" ? "struct.slab.hordi" : "struct.slab.ribbed";
    const vol = q(slabArea * R.p(key, "concrete_m3_per_m2"), "estimated");
    const c = concreteMaterials(ctx, vol.v, vol.b);
    add(ctx, {
      id: "structure.slabs",
      group: g,
      title: `خرسانة السقوف — ${labelOf(options.slab, s.slab)}`,
      unit: units.m3,
      q: vol,
      method: `مساحة السقوف ${fmt(slabArea)} م² × ${fmt(R.p(key, "concrete_m3_per_m2"), 3)} م³/م² (خرسانة مكافئة)`,
      rates: [key, "steel.slab_ribbed", ...c.rates],
      assumptions: [concreteNote],
      materials: [
        ...c.materials,
        steel(ctx, "steel.slab_ribbed", vol.v, vol.b),
        ...(s.slab === "hordi" ? [material("hordi_blocks", "بلوك هوردي", units.piece, slabArea * R.p(key, "blocks_per_m2"), 5, "estimated")] : []),
      ],
    });
  }

  if (m.flights > 0) {
    const rate = R.p("struct.stairs", "m3_per_flight");
    concreteItem("structure.stairs", "خرسانة الدرج", q(m.flights * rate, "estimated"), "steel.stairs", `${m.flights} قلبة × ${fmt(rate)} م³`, ["struct.stairs"]);
  }

  ctx.assumptions.add("معدلات الحديد منفصلة لكل عنصر إنشائي (أسس، أعمدة، جسور، سقوف، درج)، ولا تغني عن جداول التسليح.");
}

function masonry(ctx: Ctx, m: Model) {
  const { d, R } = ctx;
  const g: GroupKey = "masonry";
  const unit = d.masonry.unit;
  const key = `masonry.unit.${unit}`;
  const L = R.p(key, "length");
  const H = R.p(key, "height");
  const j = R.p(key, "joint");
  const unitName = labelOf(options.masonryUnit, unit);

  const wall = (id: string, title: string, area: Q, tCm: number, extra: string[]) => {
    const t = cm(tCm);
    const vol = area.v * t;
    const mats: MaterialLine[] = [];
    const rates = [key];
    let method: string;
    if (unit === "brick") {
      const W = R.p(key, "width");
      const perM3 = 1 / ((L + j) * (W + j) * (H + j));
      const count = vol * perM3;
      const mortar = Math.max(0, vol - count * L * W * H);
      mats.push(material("bricks", "طابوق", units.piece, count, R.waste(key), area.b));
      mats.push(...mixMaterials(ctx, "mix.mortar.masonry", mortar, area.b));
      rates.push("mix.mortar.masonry");
      method = `المساحة × السماكة ${tCm} سم = ${fmt(vol)} م³؛ ${fmt(perM3, 0)} طابوقة/م³؛ المونة = حجم الجدار − حجم الطابوق (${fmt(mortar)} م³)`;
    } else {
      const perM2 = 1 / ((L + j) * (H + j));
      const count = area.v * perM2;
      const name = unit === "block" ? `بلوك ${tCm} سم` : `ثرمستون ${tCm} سم`;
      mats.push(material(unit === "block" ? `blocks_${tCm}` : `thermostone_${tCm}`, name, units.piece, count, R.waste(key), area.b));
      if (unit === "thermostone" && d.masonry.binder === "adhesive") {
        const kg = vol * R.p(key, "adhesive_kg_per_m3");
        mats.push(material("thermostone_adhesive", "لاصق ثرمستون", units.bag, kg / R.p(key, "adhesive_bag_kg"), R.waste(key), "estimated"));
        method = `${fmt(perM2, 2)} وحدة/م²؛ اللاصق = حجم الجدار ${fmt(vol)} م³ × ${fmt(R.p(key, "adhesive_kg_per_m3"))} كغم/م³`;
      } else {
        const fill = R.opt(key, "fill") ?? 1;
        const mortar = Math.max(0, (1 - perM2 * L * H) * area.v * t * fill);
        mats.push(...mixMaterials(ctx, "mix.mortar.masonry", mortar, area.b));
        rates.push("mix.mortar.masonry");
        method = `${fmt(perM2, 2)} وحدة/م²؛ المونة = حجم المفاصل${fill !== 1 ? ` × ${fmt(fill)}` : ""} (${fmt(mortar, 3)} م³)`;
      }
    }
    add(ctx, { id, group: g, title, unit: units.m2, q: area, method, rates, assumptions: extra, materials: mats });
  };

  const extArea = q(m.extWallNet.v + m.parapetArea.v, weakest(m.extWallNet.b, d.masonry.parapet ? m.parapetArea.b : "measured"));
  wall("masonry.external", `جدران خارجية — ${unitName} ${d.masonry.extThickness} سم`, extArea, d.masonry.extThickness, [
    `مساحة الجدران = Σ (محيط الطابق × صافي ارتفاعه) − الأبواب الخارجية والشبابيك${d.masonry.parapet ? " + ستارة السطح" : ""}.`,
  ]);
  if (!m.spaces.length)
    add(ctx, { id: "masonry.internal", group: g, title: `جدران داخلية — ${unitName} ${d.masonry.intThickness} سم`, unit: units.m2, q: null, method: "", missing: "جدول الفضاءات من المخطط المعماري — لحساب أطوال الجدران الداخلية." });
  else
    wall("masonry.internal", `جدران داخلية — ${unitName} ${d.masonry.intThickness} سم`, m.intWallNet, d.masonry.intThickness, [
      `طول الجدران الداخلية ${fmt(m.intLen.v)} م من فضاءات المخطط المعماري: (Σ محيطات الفضاءات − المحيط الخارجي) ÷ 2، مطروحاً منها الأبواب الداخلية.`,
      "مساحة البناء ليست مساحة الجدران: الجدران محسوبة من الأطوال × صافي الارتفاع.",
    ]);
  ctx.assumptions.add("لم تُحسب الأعتاب والأحزمة الخرسانية ضمن خرسانة الهيكل (تظهر أطوال الأعتاب في مجموعة الأبواب والشبابيك).");
}

function plasterThickness(d: TakeoffInput, R: RateBook, which: "int" | "ext" | "ceil") {
  const v = which === "int" ? d.plaster.intThickness : which === "ext" ? d.plaster.extThickness : d.plaster.ceilThickness;
  const key = which === "int" ? "plaster.internal" : which === "ext" ? "plaster.external" : "plaster.ceiling";
  return { t: v !== null ? cm(v) : R.p(key, "thickness_m"), key };
}

/** مساحات اللبخ — تُستخدم أيضاً في الصبغ */
function plasterAreas(m: Model, d: TakeoffInput) {
  const internal = q(2 * m.intWallNet.v + m.extWallNet.v, weakest(m.intWallNet.b, m.extWallNet.b));
  const external = q(m.extWallNet.v + (d.masonry.parapet ? 2 * m.parapetArea.v : 0), weakest(m.extWallNet.b, d.masonry.parapet ? m.parapetArea.b : "measured"));
  return { internal, external, ceiling: m.ceiling };
}

function plaster(ctx: Ctx, m: Model) {
  const { d, R } = ctx;
  const g: GroupKey = "plaster";
  const A = plasterAreas(m, d);

  const coat = (id: string, title: string, area: Q, which: "int" | "ext" | "ceil", mat: "gypsum" | "cement", method: string) => {
    const { t, key } = plasterThickness(d, R, which);
    const mats: MaterialLine[] = [];
    const rates = [key];
    if (mat === "gypsum") {
      const kg = area.v * (t * 100) * R.p("mix.gypsum", "kg_per_m2_cm");
      mats.push(material("gypsum", "جص", units.bag, kg / R.p("mix.gypsum", "bag_kg"), R.waste("mix.gypsum"), weakest(area.b, "estimated")));
      rates.push("mix.gypsum");
    } else {
      mats.push(...mixMaterials(ctx, "mix.mortar.plaster", area.v * t * (1 + R.waste(key) / 100), area.b));
      rates.push("mix.mortar.plaster");
    }
    add(ctx, {
      id,
      group: g,
      title: `${title} — ${mat === "gypsum" ? "جص" : "سمنت ورمل"} ${fmt(t * 100, 1)} سم`,
      unit: units.m2,
      q: area,
      method: `${method}؛ الحجم = المساحة × ${fmt(t * 100, 1)} سم = ${fmt(area.v * t)} م³`,
      rates,
      materials: mats,
    });
  };

  if (d.plaster.internal) coat("plaster.internal", "لبخ داخلي للجدران", A.internal, "int", d.plaster.internalMaterial, "وجها الجدران الداخلية + الوجه الداخلي للجدران الخارجية بعد خصم الفتحات");
  if (d.plaster.external) coat("plaster.external", "لبخ خارجي", A.external, "ext", "cement", `الوجه الخارجي للجدران${d.masonry.parapet ? " + وجها ستارة السطح" : ""}`);
  if (d.plaster.ceilings) coat("plaster.ceilings", "لبخ السقوف", A.ceiling, "ceil", d.plaster.ceilingMaterial, "مساحة كل طابق − مقطع الجدران");
  ctx.assumptions.add("لم تُخصم مساحات التكسية (حمامات ومطابخ) من اللبخ الداخلي؛ تُخصم من الصبغ فقط.");
}

/** مساحات التكسية — تُستخدم في الصبغ والوزرة */
function wallTiling(ctx: Ctx, m: Model) {
  const { d, R } = ctx;
  const out = { bath: null as Q | null, kitchen: null as Q | null, bathLen: 0, kitchenLen: 0 };
  if (m.baths && d.tiling.bathWalls) {
    const h = d.tiling.bathHeight ?? 2.4;
    const per = m.bathAvg?.perimeter ?? R.p("room.bathroom", "perimeter_m");
    out.bath = q(m.baths.v * Math.max(0, per * h - R.p("room.bathroom", "door_m2")), m.bathAvg ? "derived" : "estimated");
    out.bathLen = m.baths.v * per;
  }
  if (m.kitchens && d.tiling.kitchenWalls) {
    const h = d.tiling.kitchenHeight ?? 0.9;
    const len = R.p("room.kitchen", "tiled_wall_m");
    out.kitchen = q(m.kitchens.v * len * h, "estimated");
    out.kitchenLen = m.kitchens.v * len;
  }
  return out;
}

function tileMaterials(ctx: Ctx, area: Q, wasteKey: string, size: string, name: string, key: string, mortarBed: boolean) {
  const { R } = ctx;
  const w = R.waste(wasteKey);
  const mats: MaterialLine[] = [
    material(key, name, units.m2, area.v, w, area.b),
    material(`${key}_pcs`, `${name} (عدد القطع ${size.replace("x", "×")})`, units.piece, area.v / tileArea(size), w, area.b),
  ];
  const rates = [wasteKey, "tiling.grout"];
  if (mortarBed) {
    mats.push(...mixMaterials(ctx, "mix.mortar.bedding", area.v * R.p("mix.mortar.bedding", "thickness_m"), weakest(area.b, "estimated")));
    rates.push("mix.mortar.bedding");
  } else {
    mats.push(material("tile_adhesive", "غراء سيراميك", units.bag, (area.v * R.p("tiling.adhesive", "kg_per_m2")) / R.p("tiling.adhesive", "bag_kg"), R.waste("tiling.adhesive"), weakest(area.b, "estimated")));
    rates.push("tiling.adhesive");
  }
  mats.push(material("grout", "ترويبة", units.kg, area.v * R.p("tiling.grout", "kg_per_m2"), R.waste("tiling.grout"), weakest(area.b, "estimated")));
  return { mats, rates };
}

function tiling(ctx: Ctx, m: Model) {
  const { d, R } = ctx;
  const g: GroupKey = "tiling";
  const t = d.tiling;
  const needBaths = "عدد الحمامات — لحساب تكسية الحمامات والعزل والصحيات.";

  if (t.floors) {
    const mat = labelOf(options.floorMaterial, t.floorMaterial);
    const { mats, rates } = tileMaterials(ctx, m.netFloor, "tiling.floor", t.floorTile, mat, `floor_${t.floorMaterial}`, t.laying === "mortar");
    add(ctx, {
      id: "tiling.floors",
      group: g,
      title: `أرضيات ${mat} ${t.floorTile.replace("x", "×")}`,
      unit: units.m2,
      q: m.netFloor,
      method: `Σ (مساحة الطابق − مقطع الجدران) = ${fmt(m.netFloor.v)} م²؛ القطع = المساحة مع الهدر ÷ مساحة القطعة`,
      rates,
      assumptions: ["الأرضيات بمادة واحدة لكل البيت؛ الحمامات والمطابخ ضمنها.", `طريقة التثبيت: ${labelOf(options.laying, t.laying)}.`],
      materials: mats,
    });
  }

  const W = wallTiling(ctx, m);
  if (t.bathWalls) {
    if (!m.baths) add(ctx, { id: "tiling.bath_walls", group: g, title: "تكسية جدران الحمامات", unit: units.m2, q: null, method: "", missing: needBaths });
    else if (W.bath) {
      const { mats, rates } = tileMaterials(ctx, W.bath, "tiling.wall", t.wallTile, "سيراميك جدران", "wall_ceramic", false);
      add(ctx, {
        id: "tiling.bath_walls",
        group: g,
        title: `تكسية جدران الحمامات بارتفاع ${fmt(t.bathHeight ?? 2.4)} م`,
        unit: units.m2,
        q: W.bath,
        method: `${m.baths.v} حمام × (المحيط ${fmt(m.bathAvg?.perimeter ?? R.p("room.bathroom", "perimeter_m"))} م${m.bathAvg ? " (متوسط الحمامات في المخطط)" : ""} × الارتفاع − الباب)`,
        rates: ["room.bathroom", ...rates],
        assumptions: ["أبعاد الحمام نموذجية من المكتبة عند عدم توفر المخطط."],
        materials: mats,
      });
    }
  }
  if (t.kitchenWalls && W.kitchen) {
    const { mats, rates } = tileMaterials(ctx, W.kitchen, "tiling.wall", t.wallTile, "سيراميك جدران", "wall_ceramic", false);
    add(ctx, {
      id: "tiling.kitchen_walls",
      group: g,
      title: `تكسية جدران المطبخ بارتفاع ${fmt(t.kitchenHeight ?? 0.9)} م`,
      unit: units.m2,
      q: W.kitchen,
      method: `${m.kitchens!.v} مطبخ × ${fmt(R.p("room.kitchen", "tiled_wall_m"))} م × الارتفاع`,
      rates: ["room.kitchen", ...rates],
      materials: mats,
    });
  }
  if (t.stairs && m.flights > 0) {
    const area = q(m.flights * R.p("tiling.stairs", "m2_per_flight"), "estimated");
    const mat = labelOf(options.stairsMaterial, t.stairsMaterial);
    add(ctx, {
      id: "tiling.stairs",
      group: g,
      title: `تغليف الدرج — ${mat}`,
      unit: units.m2,
      q: area,
      method: `${m.flights} قلبة × ${fmt(R.p("tiling.stairs", "m2_per_flight"))} م²`,
      rates: ["tiling.stairs"],
      materials: [material(`stairs_${t.stairsMaterial}`, `${mat} للدرج`, units.m2, area.v, R.waste("tiling.stairs"), "estimated")],
    });
  }
  if (t.skirting) {
    const o = m.openings;
    const len = Math.max(0, 2 * m.intLen.v + m.extLen.v - 2 * o.intDoors.v * o.intDoor.w - o.extDoors.v * o.extDoor.w - W.bathLen - W.kitchenLen);
    const lq = q(len, "estimated");
    add(ctx, {
      id: "tiling.skirting",
      group: g,
      title: "وزرة",
      unit: units.m,
      q: lq,
      method: "وجها الجدران الداخلية + الوجه الداخلي للخارجية − عرض الأبواب − الجدران المكسوة",
      rates: ["tiling.skirting"],
      materials: [material("skirting", "وزرة", units.m, len, R.waste("tiling.skirting"), "estimated")],
    });
  }
}

function paint(ctx: Ctx, m: Model) {
  const { d, R } = ctx;
  const g: GroupKey = "paint";
  const p = d.paint;
  const A = plasterAreas(m, d);
  const W = wallTiling(ctx, m);
  const tiled = (W.bath?.v ?? 0) + (W.kitchen?.v ?? 0);

  if (p.internal) {
    const area = q(Math.max(0, A.internal.v - tiled) + (p.ceilings ? A.ceiling.v : 0), weakest(A.internal.b, p.ceilings ? A.ceiling.b : "measured"));
    const mats = [material("paint_int", "صبغ داخلي", units.liter, area.v * R.p("paint.interior", "l_per_m2_coat") * p.coats, R.waste("paint.interior"), weakest(area.b, "estimated"))];
    const rates = ["paint.interior"];
    if (p.primer) {
      mats.push(material("primer", "أساس (برايمر)", units.liter, area.v * R.p("paint.primer", "l_per_m2"), R.waste("paint.primer"), weakest(area.b, "estimated")));
      rates.push("paint.primer");
    }
    if (p.putty) {
      mats.push(material("putty", "معجون", units.kg, area.v * R.p("paint.putty", "kg_per_m2_coat") * p.puttyCoats, R.waste("paint.putty"), weakest(area.b, "estimated")));
      rates.push("paint.putty");
    }
    add(ctx, {
      id: "paint.internal",
      group: g,
      title: `صبغ داخلي — ${p.coats} ${p.coats === 1 ? "وجه" : "أوجه"}${p.putty ? ` مع معجون ${p.puttyCoats} ${p.puttyCoats === 1 ? "وجه" : "أوجه"}` : ""}`,
      unit: units.m2,
      q: area,
      method: `مساحة اللبخ الداخلي − التكسية${p.ceilings ? " + السقوف" : ""}؛ الكمية = المساحة × الاستهلاك × عدد الأوجه`,
      rates,
      materials: mats,
    });
  }
  if (p.external) {
    const facade = d.groups.includes("extras") && d.extras.facade ? facadeArea(ctx, m) : null;
    const area = q(Math.max(0, A.external.v - (facade?.v ?? 0)), weakest(A.external.b, facade?.b ?? "measured"));
    const mats = [material("paint_ext", "صبغ خارجي", units.liter, area.v * R.p("paint.exterior", "l_per_m2_coat") * p.coats, R.waste("paint.exterior"), weakest(area.b, "estimated"))];
    const rates = ["paint.exterior"];
    if (p.primer) {
      mats.push(material("primer", "أساس (برايمر)", units.liter, area.v * R.p("paint.primer", "l_per_m2"), R.waste("paint.primer"), weakest(area.b, "estimated")));
      rates.push("paint.primer");
    }
    add(ctx, {
      id: "paint.external",
      group: g,
      title: `صبغ خارجي — ${p.coats} ${p.coats === 1 ? "وجه" : "أوجه"}`,
      unit: units.m2,
      q: area,
      method: `مساحة اللبخ الخارجي${facade ? " − مساحة تشطيب الواجهة" : ""}؛ الكمية = المساحة × الاستهلاك × عدد الأوجه`,
      rates,
      materials: mats,
    });
  }
}

function insulationMaterials(ctx: Ctx, area: Q): { mats: MaterialLine[]; rates: string[] } {
  const { d, R } = ctx;
  const b = weakest(area.b, "estimated");
  if (d.insulation.system === "membrane") {
    const k = "insul.membrane";
    return {
      mats: [
        material("membrane_rolls", "رولات عزل بيتومينية", units.roll, (area.v * (1 + R.p(k, "overlap"))) / R.p(k, "roll_m2"), R.waste(k), b),
        material("bitumen_primer", "برايمر بيتوميني", units.liter, area.v * R.p(k, "primer_l_per_m2"), R.waste(k), b),
      ],
      rates: [k],
    };
  }
  if (d.insulation.system === "liquid") {
    const k = "insul.liquid";
    return { mats: [material("liquid_insulation", "مادة عزل سائلة", units.kg, area.v * R.p(k, "kg_per_m2_coat") * R.p(k, "coats"), R.waste(k), b)], rates: [k] };
  }
  const k = "insul.cementitious";
  return { mats: [material("cement_insulation", "مادة عزل سمنتية", units.kg, area.v * R.p(k, "kg_per_m2"), R.waste(k), b)], rates: [k] };
}

function insulation(ctx: Ctx, m: Model) {
  const { d, R } = ctx;
  const g: GroupKey = "insulation";
  const sys = labelOf(options.insulation, d.insulation.system);
  if (d.insulation.roof) {
    const up = R.p("insul.areas", "roof_upturn_m");
    const area = q(m.roof.v + m.parapetLen.v * up, weakest(m.roof.b, m.parapetLen.b, "estimated"));
    const { mats, rates } = insulationMaterials(ctx, area);
    add(ctx, {
      id: "insulation.roof",
      group: g,
      title: `عزل السطح — ${sys}`,
      unit: units.m2,
      q: area,
      method: `مساحة السطح ${fmt(m.roof.v)} م² + محيط السطح ${fmt(m.parapetLen.v)} م × قلبة ${fmt(up)} م`,
      rates: ["insul.areas", ...rates],
      materials: mats,
    });
  }
  if (d.insulation.baths) {
    if (!m.baths) add(ctx, { id: "insulation.baths", group: g, title: "عزل الحمامات", unit: units.m2, q: null, method: "", missing: "عدد الحمامات — لحساب تكسية الحمامات والعزل والصحيات." });
    else {
      const up = R.p("insul.areas", "bath_upturn_m");
      const bf = m.bathAvg?.floor ?? R.p("room.bathroom", "floor_m2");
      const bp = m.bathAvg?.perimeter ?? R.p("room.bathroom", "perimeter_m");
      const area = q(m.baths.v * (bf + bp * up), m.bathAvg ? "derived" : "estimated");
      const { mats, rates } = insulationMaterials(ctx, area);
      add(ctx, {
        id: "insulation.baths",
        group: g,
        title: `عزل الحمامات — ${sys}`,
        unit: units.m2,
        q: area,
        method: `${m.baths.v} حمام × (الأرضية ${fmt(bf)} م² + المحيط ${fmt(bp)} م × قلبة ${fmt(up)} م)${m.bathAvg ? " — من حمامات المخطط" : ""}`,
        rates: ["insul.areas", "room.bathroom", ...rates],
        materials: mats,
      });
    }
  }
  if (d.insulation.tanks) {
    const count = d.insulation.tankCount !== null ? q(d.insulation.tankCount, "measured") : q(1, "estimated");
    const vol = d.insulation.tankVolume ?? R.p("insul.areas", "tank_volume_m3");
    const side = Math.cbrt(vol);
    const area = q(count.v * 6 * side * side, weakest(count.b, d.insulation.tankVolume !== null ? "derived" : "estimated"));
    const { mats, rates } = insulationMaterials(ctx, area);
    add(ctx, {
      id: "insulation.tanks",
      group: g,
      title: `عزل الخزانات — ${sys}`,
      unit: units.m2,
      q: area,
      method: `${count.v} خزان × أوجه مكعب حجمه ${fmt(vol)} م³`,
      rates: ["insul.areas", ...rates],
      assumptions: ["الخزان مكعب الشكل عند عدم توفر أبعاده؛ تُعزل الأوجه الستة من الداخل."],
      materials: mats,
    });
  }
}

function openings(ctx: Ctx, m: Model) {
  const { R } = ctx;
  const g: GroupKey = "openings";
  const o = m.openings;
  const row = (id: string, title: string, count: Q, size: { w: number; h: number; b: Basis }) => {
    const area = count.v * size.w * size.h;
    add(ctx, {
      id,
      group: g,
      title: `${title} (${fmt(size.w)}×${fmt(size.h)} م)`,
      unit: units.count,
      q: count,
      method: count.b === "measured" ? "العدد مُدخل من المستخدم" : count.b === "derived" ? "العدد مشتق من فضاءات المخطط المعماري (أبواب وشبابيك كل نوع فضاء)" : "العدد مقدّر من مساحة البناء",
      rates: count.b === "measured" && size.b === "measured" ? [] : ["openings.estimate", "openings.sizes"],
      assumptions: [`مساحة الفتحات ${fmt(area)} م² (${size.b === "measured" ? "بالأبعاد المدخلة" : "بأبعاد نموذجية"}).`],
      materials: [],
    });
  };
  row("openings.ext_doors", "أبواب خارجية", o.extDoors, o.extDoor);
  row("openings.int_doors", "أبواب داخلية", o.intDoors, o.intDoor);
  row("openings.windows", "شبابيك", o.windows, o.window);
  const winArea = q(o.windows.v * o.window.w * o.window.h, weakest(o.windows.b, o.window.b));
  add(ctx, {
    id: "openings.windows_area",
    group: g,
    title: "مساحة فتحات الشبابيك",
    unit: units.m2,
    q: winArea,
    method: "عدد الشبابيك × العرض × الارتفاع",
    rates: winArea.b === "measured" ? [] : ["openings.sizes"],
    assumptions: ["هذه مساحة الفتحات وليست كمية الألمنيوم أو الزجاج."],
  });
  add(ctx, {
    id: "openings.aluminium",
    group: g,
    title: "مقاطع الألمنيوم والزجاج",
    unit: units.m2,
    q: null,
    method: "لا تُحسب ككمية دقيقة دون نظام المقاطع والتقسيمات.",
    missing: "نظام الألمنيوم (المقطع) وتقسيمات كل شباك وأبعاده الفعلية — لحساب الألمنيوم والزجاج.",
  });
  const b = R.p("openings.lintel", "bearing_m");
  const len = o.extDoors.v * (o.extDoor.w + 2 * b) + o.intDoors.v * (o.intDoor.w + 2 * b) + o.windows.v * (o.window.w + 2 * b);
  add(ctx, {
    id: "openings.lintels",
    group: g,
    title: "أعتاب فوق الفتحات",
    unit: units.m,
    q: q(len, "estimated"),
    method: `Σ عدد الفتحات × (العرض + 2 × ${fmt(b)} م)`,
    rates: ["openings.lintel"],
  });
}

/** الكهرباء والصحيات: تُستنتج من فضاءات المخطط (services.ts). الإصدار السابق (أعداد يدخلها المستخدم أو تقدير من المساحة) في archive/engine-v1.ts */
function needsSpaces(ctx: Ctx, g: GroupKey, title: string) {
  add(ctx, { id: `${g}.spaces`, group: g, title, unit: units.point, q: null, method: "", missing: "جدول الفضاءات من المخطط المعماري — تُستنتج منه الكهرباء والصحيات." });
}

function facadeArea(ctx: Ctx, m: Model): Q | null {
  const { d, R } = ctx;
  if (d.extras.facadeArea !== null) return q(d.extras.facadeArea, "measured");
  const h = m.heights.v + (d.masonry.parapet ? R.p("masonry.parapet", "height_m") : 0);
  const width = d.project.frontage ?? m.groundDims.a;
  return q(width * h * (1 - R.p("extras.facade", "openings_ratio")), weakest(d.project.frontage ? "derived" : m.shapeBasis, "estimated"));
}

function extras(ctx: Ctx, m: Model) {
  const { d, R } = ctx;
  const g: GroupKey = "extras";
  const x = d.extras;
  if (x.facade) {
    const area = facadeArea(ctx, m)!;
    const fin = x.facadeFinish === "other" ? x.facadeOther || "تشطيب آخر" : labelOf(options.facadeFinish, x.facadeFinish);
    add(ctx, {
      id: "extras.facade",
      group: g,
      title: `تشطيب الواجهة الأمامية — ${fin}`,
      unit: units.m2,
      q: area,
      method: x.facadeArea !== null ? "المساحة مُدخلة من المستخدم" : "عرض الواجهة × الارتفاع الكلي − نسبة الفتحات",
      rates: x.facadeArea !== null ? ["extras.facade"] : ["extras.facade", "masonry.parapet"],
      materials: [material("facade_finish", `${fin} للواجهة`, units.m2, area.v, R.waste("extras.facade"), area.b)],
    });
  }
  if (x.balustrade) {
    if (m.flights > 0) {
      const len = q(m.flights * R.p("extras.balustrade", "m_per_flight"), "estimated");
      add(ctx, {
        id: "extras.balustrade",
        group: g,
        title: `محجّر الدرج — ${labelOf(options.balustrade, x.balustradeType)}`,
        unit: units.m,
        q: len,
        method: `${m.flights} قلبة × ${fmt(R.p("extras.balustrade", "m_per_flight"))} م`,
        rates: ["extras.balustrade"],
      });
    } else add(ctx, { id: "extras.balustrade", group: g, title: "محجّر الدرج", unit: units.m, q: null, method: "", missing: "وجود الدرج (في مجموعة الأساسات والهيكل) — لحساب محجّر الدرج." });
  }
  if (x.gypsum) {
    const k = "extras.gypsum_board";
    const area = x.gypsumArea !== null ? q(x.gypsumArea, "measured") : q(m.total.v * R.p(k, "share_of_floor"), "estimated");
    add(ctx, {
      id: "extras.gypsum",
      group: g,
      title: "جبس بورد وأسقف ثانوية",
      unit: units.m2,
      q: area,
      method: x.gypsumArea !== null ? "المساحة مُدخلة من المستخدم" : `${fmt(R.p(k, "share_of_floor") * 100, 0)}% من مساحة البناء`,
      rates: [k],
      materials: [
        material("gypsum_board", "ألواح جبس بورد", units.sheet, area.v / R.p(k, "sheet_m2"), R.waste(k), area.b),
        material("gypsum_profiles", "مقاطع جبس بورد", units.m, area.v * R.p(k, "profile_m_per_m2"), R.waste(k), weakest(area.b, "estimated")),
      ],
    });
  }
  if (x.decor) {
    add(ctx, {
      id: "extras.decor",
      group: g,
      title: `ديكورات${x.decorNote ? ` — ${x.decorNote.slice(0, 80)}` : ""}`,
      unit: units.lump,
      q: null,
      method: "",
      missing: "تفاصيل الديكورات ومخططاتها — لا يمكن حصرها تقديرياً.",
    });
  }
  if (x.kitchens) {
    const len = x.kitchenLength !== null ? q(x.kitchenLength, "measured") : m.kitchens ? q(m.kitchens.v * R.p("extras.kitchen", "m_per_kitchen"), "estimated") : null;
    add(ctx, {
      id: "extras.kitchens",
      group: g,
      title: "مطابخ وخزائن ثابتة",
      unit: units.m,
      q: len,
      method: x.kitchenLength !== null ? "الطول مُدخل من المستخدم" : "عدد المطابخ × الطول لكل مطبخ",
      rates: x.kitchenLength !== null ? [] : ["extras.kitchen"],
      missing: "عدد المطابخ أو طول الكاونتر الفعلي.",
    });
  }
  x.custom.forEach((c, i) => {
    if (!c.name) return;
    add(ctx, {
      id: `extras.custom.${i}`,
      group: g,
      title: c.name,
      unit: (Object.values(units) as string[]).includes(c.unit) ? (c.unit as Unit) : units.count,
      q: c.qty !== null ? q(c.qty, "measured") : null,
      method: "عمل إضافي أدخله المستخدم",
      missing: `كمية «${c.name}».`,
    });
  });
}

/* ───────────── التشغيل ───────────── */

const GROUP_FNS: Record<GroupKey, (ctx: Ctx, m: Model) => void> = {
  structure,
  masonry,
  plaster,
  tiling,
  paint,
  insulation,
  openings,
  electrical: (ctx, m) => (m.spaces.length ? null : needsSpaces(ctx, "electrical", "الكهرباء")),
  plumbing: (ctx, m) => (m.spaces.length ? null : needsSpaces(ctx, "plumbing", "الصحيات")),
  extras,
};

export function computeTakeoff(d: TakeoffInput, rates: Rate[]): TakeoffResult {
  const R = new RateBook(rates);
  const ctx: Ctx = { d, R, items: [], missing: new Set(), assumptions: new Set() };
  const m = buildModel(ctx);
  const notes: string[] = [];

  if (!m) {
    return {
      engineVersion: ENGINE_VERSION,
      computedAt: new Date().toISOString(),
      derived: [],
      groups: [],
      materials: [],
      missing: ["مساحة وارتفاع كل طابق — أساس كل الحسابات."],
      assumptions: [],
      notes: [],
      ratesUsed: [],
      counts: { measured: 0, derived: 0, estimated: 0, unavailable: 0 },
    };
  }

  // تحليل الفضاءات (كهرباء وصحيات) مرة واحدة يُستخدم في المجموعتين وفي جدول الفضاءات
  const services = m.spaces.length && (d.groups.includes("electrical") || d.groups.includes("plumbing")) ? analyzeSpaces(ctx, m) : null;
  const serviceDerived: DerivedValue[] = [];
  for (const key of Object.keys(GROUP_FNS) as GroupKey[]) {
    if (!d.groups.includes(key)) continue;
    GROUP_FNS[key](ctx, m);
    if (services && key === "electrical") serviceDerived.push(...electricalFromSpaces(ctx, m, services));
    if (services && key === "plumbing") serviceDerived.push(...plumbingFromSpaces(ctx, m, services));
  }

  const groups = (Object.keys(GROUP_FNS) as GroupKey[])
    .filter((k) => d.groups.includes(k))
    .map((k) => ({ key: k, title: groupTitles[k], items: ctx.items.filter((i) => i.group === k) }))
    .filter((gr) => gr.items.length);

  // ملخص المواد: تجميع المادة نفسها من كل الفقرات (الحديد بالطن)
  const summary = new Map<string, MaterialSummary>();
  for (const it of ctx.items) {
    for (const mt of it.materials) {
      const isSteel = mt.key === "steel";
      const id = `${mt.key}|${isSteel ? units.ton : mt.unit}`;
      const qty = isSteel ? mt.qty / 1000 : mt.qty;
      const cur = summary.get(id);
      if (cur) {
        cur.qty += qty;
        cur.basis = weakest(cur.basis, mt.basis);
        if (!cur.groups.includes(it.group)) cur.groups.push(it.group);
      } else summary.set(id, { key: mt.key, name: mt.name.replace(/ \(عدد القطع.*\)$/, " (قطع)"), unit: isSteel ? units.ton : mt.unit, qty, basis: mt.basis, groups: [it.group] });
    }
  }
  const materials = [...summary.values()].map((s) => ({ ...s, qty: s.unit === units.ton ? Math.round(s.qty * 1000) / 1000 : round(s.qty, s.unit) }));

  const concreteTotal = sum(ctx.items.filter((i) => i.group === "structure" && i.unit === units.m3 && i.qty !== null && i.id !== "structure.blinding").map((i) => i.qty!));

  const derivedRaw: DerivedValue[] = [
    { key: "total", label: "إجمالي مساحة البناء", unit: units.m2, value: m.total.v, basis: m.total.b, note: "مجموع مساحات الطوابق" },
    { key: "ground", label: "مساحة الطابق الأرضي", unit: units.m2, value: m.ground.v, basis: m.ground.b },
    { key: "roof", label: "مساحة السطح المكشوف", unit: units.m2, value: m.roof.v, basis: m.roof.b },
    { key: "ext_len", label: "أطوال الجدران الخارجية (كل الطوابق)", unit: units.m, value: m.extLen.v, basis: m.extLen.b },
    { key: "int_len", label: "أطوال الجدران الداخلية (كل الطوابق)", unit: units.m, value: m.intLen.v, basis: m.intLen.b },
    { key: "ext_wall", label: "صافي مساحة الجدران الخارجية", unit: units.m2, value: m.extWallNet.v, basis: m.extWallNet.b },
    { key: "int_wall", label: "صافي مساحة الجدران الداخلية", unit: units.m2, value: m.intWallNet.v, basis: m.intWallNet.b },
    { key: "net_floor", label: "صافي مساحة الأرضيات والسقوف", unit: units.m2, value: m.netFloor.v, basis: m.netFloor.b },
    { key: "slab_t", label: "سماكة السقف المستخدمة", unit: units.cm, value: m.slabT.v * 100, basis: m.slabT.b },
    { key: "flights", label: "قلبات الدرج", unit: units.count, value: m.flights, basis: "derived" },
    ...(m.spaces.length
      ? [
          { key: "spaces", label: "عدد الفضاءات في المخطط", unit: units.count, value: sum(m.spaces.map((x) => x.n)), basis: "derived" as const },
          { key: "baths", label: "الحمامات (من الفضاءات)", unit: units.count, value: m.baths?.v ?? 0, basis: "derived" as const },
          { key: "kitchens", label: "المطابخ (من الفضاءات)", unit: units.count, value: m.kitchens?.v ?? 0, basis: "derived" as const },
        ]
      : []),
    ...serviceDerived,
    ...(concreteTotal ? [{ key: "concrete", label: "إجمالي الخرسانة الإنشائية", unit: units.m3, value: concreteTotal, basis: weakest(...ctx.items.filter((i) => i.group === "structure" && i.qty !== null).map((i) => i.basis)) }] : []),
  ];
  const derived = derivedRaw.map((x) => ({ ...x, value: round(x.value, x.unit) }));

  const used = rates.filter((r) => R.used.has(r.key));
  const pending = used.filter((r) => !r.approved);
  if (pending.length)
    notes.push(`${pending.length} من المعدلات المستخدمة في هذا الحصر قيم ابتدائية لم يعتمدها مهندس المنصة بعد. راجع جدول المعدلات قبل استخدام الكميات في التعاقد أو الشراء.`);
  notes.push("الكميات مبنية على المخطط المعماري وجدول فضاءاته ومعدلات هندسية مرجعية، ولا تُعد نهائية أو مطابقة للتنفيذ. للحصول على كميات من الأبعاد والتفاصيل الفعلية اطلب «حصر كميات بمخططات كاملة».");
  if (services) notes.push("الكهرباء والصحيات مستنتجة من وظيفة كل فضاء وأبعاده ومكتبة البيانات الهندسية، وليست تفاصيل تنفيذية: تحتاج مخططاً كهربائياً وصحياً معتمداً قبل الشراء أو التنفيذ.");
  notes.push("غير مشمول: الحفريات والدفن، القوالب (الخشب)، أعمال الحدائق والأسوار، التكييف المركزي، والأسعار. خدمة التسعير منفصلة عن الحصر.");
  if (d.structure.foundation !== "unknown" && d.groups.includes("structure")) notes.push("نوع الأساس وأبعاده يجب أن تُحدد بتصميم إنشائي يعتمد على فحص التربة.");

  const counts = { measured: 0, derived: 0, estimated: 0, unavailable: 0 } as Record<Basis, number>;
  for (const it of ctx.items) counts[it.basis]++;

  return {
    engineVersion: ENGINE_VERSION,
    computedAt: new Date().toISOString(),
    derived,
    groups,
    materials,
    missing: [...ctx.missing],
    assumptions: [...ctx.assumptions],
    notes,
    ratesUsed: used.map((r) => r.key),
    counts,
    ...(services ? { spaces: breakdownOf(services) } : {}),
  };
}
