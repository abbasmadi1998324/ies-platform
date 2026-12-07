import type { Rate, RateParam } from "./rates";

/**
 * مكتبة البيانات الهندسية لمسار «حصر كميات بمخططات محدودة».
 *
 * تُستخدم لاستنتاج الكهرباء والصحيات من فضاءات المخطط المعماري (نوع الفضاء وأبعاده ووظيفته)
 * بدل أن يُدخل المستخدم أعداد النقاط أو أطوال الأنابيب.
 *
 * - كل القيم هنا قيم ابتدائية (approved=false) تُعدّل وتُعتمد من لوحة الإدارة (/admin/takeoff-rates)
 *   وتُحفظ في قاعدة البيانات مع المصدر ورقم الإصدار وسجل التعديلات — مثل بقية المعدلات.
 * - لا يحتوي هذا الملف على منطق حساب؛ المحرك (services.ts) يقرأ القيم من هنا فقط.
 * - النتائج المبنية عليها تقديرية وليست تفاصيل تنفيذية.
 */

const DATE = "2026-12-07";

const SRC = {
  spaces:
    "قيمة ابتدائية لتصميم كهربائي وصحي سكني نموذجي، مبنية على الممارسة الشائعة في البيوت العراقية ومستويات الإنارة الإرشادية للمساكن. تحتاج مراجعة مهندس كهرباء أو صحية واعتمادها، وتُعدّل حسب المشروع.",
  lighting: "قيمة ابتدائية من النشرات الفنية الشائعة لوحدات الإنارة LED. التدفق الضوئي والقدرة يختلفان حسب المنتج المعتمد.",
  appliances: "قدرة تقريبية شائعة للأجهزة المنزلية من النشرات الفنية. تختلف حسب الجهاز الفعلي وتُعدّل حسب المنتج.",
  wiring:
    "قيمة ابتدائية وفق الممارسة الشائعة للتمديدات المنزلية أحادية الطور. مقاطع الأسلاك وسعات الكيبلات تقريبية وتعتمد على طريقة التمديد وطول المسار وجداول المصنّع، وتُعتمد من مهندس كهرباء.",
  plumbing:
    "قيمة ابتدائية وفق الممارسة الشائعة لتمديدات الماء (PPR) والصرف (PVC) في البيوت السكنية. وحدات الصرف (DFU) وأقطار الأنابيب إرشادية وتُعتمد من مهندس صحية.",
};

const p = (key: string, label: string, unit: string, value: number, min = 0, max = 100_000): RateParam => ({ key, label, unit, value, min, max });

type Def = Omit<Rate, "approved" | "updatedAt" | "version" | "materials" | "inputs" | "wastePct"> & Partial<Pick<Rate, "materials" | "inputs" | "wastePct">>;
const r = (d: Def): Rate => ({ materials: [], inputs: [], wastePct: 0, ...d, approved: false, updatedAt: DATE, version: 1 });

/* ───────────── أنواع الفضاءات ───────────── */

/** مفاتيح أنواع الفضاءات — التسميات العربية في input.ts */
export type SpaceType = "reception" | "living" | "bedroom" | "kitchen" | "bathroom" | "corridor" | "stairs" | "garage" | "outdoor" | "storage" | "other";

/** وحدة الإنارة الرئيسية لكل نوع فضاء (تصنيف وصفي؛ أرقام كل وحدة في مكتبة الإنارة) */
export const spaceFixture: Record<SpaceType, "downlight" | "waterproof" | "outdoor" | "batten"> = {
  reception: "downlight",
  living: "downlight",
  bedroom: "downlight",
  kitchen: "downlight",
  bathroom: "waterproof",
  corridor: "downlight",
  stairs: "downlight",
  garage: "batten",
  outdoor: "outdoor",
  storage: "batten",
  other: "downlight",
};

/** معاملات الكهرباء المشتركة لكل فضاء */
const elec = (v: { lux: number; main: number; sockPerM: number; sockMin: number; swMin: number; tv: number; data: number; cam: number; ac: number }) => [
  p("lux", "مستوى الإنارة المطلوب", "لكس", v.lux, 0, 2000),
  p("main_fixtures", "وحدات إنارة مركزية (ثريا)", "عدد", v.main, 0, 10),
  p("sockets_per_m", "برايز اعتيادية لكل متر من المحيط", "بريزة/م", v.sockPerM, 0, 2),
  p("sockets_min", "أقل عدد برايز", "عدد", v.sockMin, 0, 30),
  p("switches_min", "أقل عدد مفاتيح", "عدد", v.swMin, 0, 10),
  p("tv", "نقاط تلفزيون", "نقطة", v.tv, 0, 10),
  p("data", "نقاط إنترنت", "نقطة", v.data, 0, 10),
  p("cameras", "كاميرات مراقبة", "عدد", v.cam, 0, 20),
  p("ac_w_per_m2", "حمل التبريد لكل م² (0 = بدون تكييف)", "واط/م²", v.ac, 0, 600),
];

/** معاملات الأبواب والشبابيك (تُستخدم لاشتقاق الفتحات من الفضاءات) */
const open = (doors: number, windows: number) => [p("doors", "أبواب داخلية للفضاء", "عدد", doors, 0, 10), p("windows", "شبابيك للفضاء", "عدد", windows, 0, 20)];

/** معاملات الصحيات لكل فضاء */
const wet = (v: Partial<Record<"wc" | "basin" | "shower" | "sink" | "floor_drain" | "washer" | "hose", number>>) =>
  [
    ["wc", "مراحيض", v.wc],
    ["basin", "مغاسل", v.basin],
    ["shower", "شاورات", v.shower],
    ["sink", "مغاسل مطبخ", v.sink],
    ["floor_drain", "مصارف أرضية", v.floor_drain],
    ["washer", "نقطة غسالة", v.washer],
    ["hose", "حنفية خدمة (غسيل)", v.hose],
  ]
    .filter(([, , n]) => n !== undefined)
    .map(([k, l, n]) => p(k as string, l as string, "عدد", n as number, 0, 10));

const space = (type: SpaceType, name: string, method: string, params: RateParam[]) =>
  r({
    key: `space.${type}`,
    category: "spaces",
    name,
    unit: "فضاء",
    inputs: ["نوع الفضاء", "طول وعرض الفضاء من المخطط", "ارتفاع الطابق"],
    method,
    params,
    source: SRC.spaces,
  });

const LIGHT = "نقاط الإنارة = (المساحة × مستوى الإنارة ÷ (تدفق الوحدة × معامل الصيانة × معامل الاستخدام)) مع الوحدات المركزية؛ البرايز = المحيط × المعدل (بحد أدنى)";

export const spaceRates: Rate[] = [
  space("reception", "استقبال (ضيوف)", `${LIGHT}؛ التكييف = المساحة × حمل التبريد ÷ سعة الوحدة.`, [
    ...elec({ lux: 200, main: 1, sockPerM: 0.3, sockMin: 4, swMin: 2, tv: 1, data: 1, cam: 0, ac: 230 }),
    ...open(1, 2),
  ]),
  space("living", "معيشة (هول)", `${LIGHT}.`, [...elec({ lux: 200, main: 1, sockPerM: 0.3, sockMin: 4, swMin: 2, tv: 1, data: 1, cam: 0, ac: 230 }), ...open(0, 1)]),
  space("bedroom", "غرفة نوم", `${LIGHT}؛ عدد الساكنين لكل غرفة يُستخدم لحجم خزان الماء.`, [
    ...elec({ lux: 150, main: 1, sockPerM: 0.25, sockMin: 3, swMin: 2, tv: 1, data: 1, cam: 0, ac: 220 }),
    ...open(1, 1),
    p("persons", "ساكنون لكل غرفة نوم", "شخص", 2, 0, 6),
  ]),
  space("kitchen", "مطبخ", `${LIGHT}؛ يُضاف إليها برايز الأجهزة من مكتبة الأجهزة (ثلاجة، فرن، ساحبة، غسالة...).`, [
    ...elec({ lux: 300, main: 0, sockPerM: 0, sockMin: 0, swMin: 1, tv: 0, data: 0, cam: 0, ac: 0 }),
    ...open(1, 1),
    ...wet({ sink: 1, floor_drain: 1, washer: 1 }),
  ]),
  space("bathroom", "حمام / مرافق", `${LIGHT}؛ الشاور لا يُحسب إذا كانت مساحة الحمام أقل من الحد الأدنى (مرافق صغيرة).`, [
    ...elec({ lux: 150, main: 0, sockPerM: 0, sockMin: 1, swMin: 1, tv: 0, data: 0, cam: 0, ac: 0 }),
    ...open(1, 0),
    ...wet({ wc: 1, basin: 1, shower: 1, floor_drain: 1 }),
    p("shower_min_m2", "أقل مساحة حمام لاحتساب شاور", "م²", 2.5, 0, 20),
  ]),
  space("corridor", "ممر", `${LIGHT}؛ مفاتيح الممر عادةً تبادلية (من طرفين).`, [...elec({ lux: 100, main: 0, sockPerM: 0.1, sockMin: 1, swMin: 2, tv: 0, data: 0, cam: 0, ac: 0 }), ...open(0, 0)]),
  space("stairs", "درج", `${LIGHT}؛ مفاتيح تبادلية بين الطوابق.`, [...elec({ lux: 100, main: 0, sockPerM: 0, sockMin: 0, swMin: 2, tv: 0, data: 0, cam: 0, ac: 0 }), ...open(0, 1)]),
  space("garage", "كراج", `${LIGHT}؛ تُضاف حنفية خدمة ومصرف أرضي وكاميرا.`, [
    ...elec({ lux: 100, main: 0, sockPerM: 0.1, sockMin: 2, swMin: 1, tv: 0, data: 0, cam: 1, ac: 0 }),
    ...open(0, 0),
    ...wet({ floor_drain: 1, hose: 1 }),
  ]),
  space("outdoor", "فضاء خارجي (حديقة، ممشى، سطح)", "إنارة خارجية مقاومة للماء حسب المساحة؛ برايز خارجية؛ كاميرات؛ حنفية خدمة. لا يُحسب ضمن الجدران الداخلية.", [
    ...elec({ lux: 30, main: 0, sockPerM: 0.05, sockMin: 1, swMin: 1, tv: 0, data: 0, cam: 1, ac: 0 }),
    ...wet({ floor_drain: 1, hose: 1 }),
  ]),
  space("storage", "مخزن / غرفة خدمة", `${LIGHT}.`, [...elec({ lux: 100, main: 0, sockPerM: 0.1, sockMin: 1, swMin: 1, tv: 0, data: 0, cam: 0, ac: 0 }), ...open(1, 0)]),
  space("other", "فضاء آخر", `${LIGHT}.`, [...elec({ lux: 150, main: 0, sockPerM: 0.2, sockMin: 2, swMin: 1, tv: 0, data: 0, cam: 0, ac: 0 }), ...open(1, 1)]),
];

/* ───────────── الأجهزة وأحمالها ───────────── */

/** نوع التوصيل: 0 نقطة تغذية ثابتة، 1 بريزة اعتيادية، 2 بريزة صاروخية بدائرة مستقلة */
const appl = (space: "kitchen" | "bathroom", key: string, name: string, watts: number, qty: number, outlet: 0 | 1 | 2) =>
  r({
    key: `appl.${space}.${key}`,
    category: "appliances",
    name,
    unit: "جهاز",
    inputs: [space === "kitchen" ? "كل مطبخ في جدول الفضاءات" : "كل حمام في جدول الفضاءات"],
    method: "يُضاف لكل فضاء من نوعه: العدد × (بريزة أو نقطة تغذية)؛ القدرة تدخل في الحمل الكلي واختيار القاطع الرئيسي.",
    params: [
      p("watts", "القدرة", "واط", watts, 0, 15_000),
      p("qty", "العدد لكل فضاء", "عدد", qty, 0, 10),
      p("outlet", "التوصيل (0 ثابت، 1 بريزة اعتيادية، 2 بريزة صاروخية بدائرة مستقلة)", "رمز", outlet, 0, 2),
    ],
    source: SRC.appliances,
  });

export const applianceRates: Rate[] = [
  appl("kitchen", "fridge", "ثلاجة", 300, 1, 1),
  appl("kitchen", "freezer", "مجمدة", 250, 0, 1),
  appl("kitchen", "oven", "فرن كهربائي / طباخ", 3000, 1, 2),
  appl("kitchen", "hood", "ساحبة (شفاط مطبخ)", 250, 1, 1),
  appl("kitchen", "microwave", "مايكروويف", 1200, 1, 1),
  appl("kitchen", "small", "أجهزة صغيرة على الكاونتر (كتلي، خلاط...)", 800, 3, 1),
  appl("kitchen", "washer", "غسالة ملابس", 2200, 1, 2),
  appl("kitchen", "dishwasher", "غسالة صحون", 1800, 0, 2),
  appl("kitchen", "heater", "سخان ماء للمطبخ", 2000, 0, 2),
  appl("bathroom", "heater", "سخان ماء (گيزر كهربائي) — للحمام الذي فيه شاور", 2500, 1, 2),
  appl("bathroom", "fan", "ساحبة هواء الحمام", 40, 1, 0),
];

/* ───────────── الإنارة والأسلاك والقواطع ───────────── */

const light = (key: string, name: string, lm: number, w: number) =>
  r({
    key: `light.${key}`,
    category: "elec_lib",
    name: `وحدة إنارة: ${name}`,
    materials: [name],
    unit: "وحدة",
    inputs: ["مستوى الإنارة ومساحة الفضاء"],
    method: "عدد الوحدات = اللومن المطلوب ÷ (تدفق الوحدة × معامل الصيانة × معامل الاستخدام).",
    params: [p("lumens", "التدفق الضوئي", "لومن", lm, 50, 50_000), p("watts", "القدرة", "واط", w, 1, 2000)],
    source: SRC.lighting,
  });

export const electricalLibraryRates: Rate[] = [
  light("downlight", "سبوت لايت LED (داون لايت)", 900, 10),
  light("pendant", "ثريا / وحدة مركزية", 2500, 30),
  light("waterproof", "وحدة مقاومة للرطوبة (حمامات)", 800, 12),
  light("outdoor", "إنارة خارجية مقاومة للماء", 700, 12),
  light("batten", "وحدة خطية LED (كراج، مخزن)", 2000, 20),
  r({
    key: "light.calc",
    category: "elec_lib",
    name: "معاملات حساب الإنارة",
    unit: "—",
    inputs: ["مساحة الفضاء", "مستوى الإنارة"],
    method: "اللومن المطلوب = المساحة × اللكس ÷ (معامل الصيانة × معامل الاستخدام)؛ المفاتيح = نقاط الإنارة ÷ النقاط لكل مفتاح (بحد أدنى للفضاء).",
    params: [p("mf", "معامل الصيانة", "—", 0.8, 0.3, 1), p("uf", "معامل الاستخدام", "—", 0.6, 0.2, 1), p("points_per_switch", "نقاط إنارة لكل مفتاح", "نقطة", 3, 1, 10)],
    source: SRC.lighting,
  }),
  r({
    key: "elec.circuits",
    category: "elec_lib",
    name: "الدوائر والقواطع واللوحات",
    materials: ["قواطع", "لوحات توزيع", "قاطع تسرب أرضي"],
    unit: "دائرة",
    inputs: ["نقاط الإنارة والبرايز والأجهزة لكل طابق"],
    method:
      "دوائر الإنارة = نقاط الطابق ÷ النقاط لكل دائرة؛ دوائر البرايز كذلك؛ لكل بريزة صاروخية ووحدة تكييف دائرة مستقلة. لوحة لكل طابق. سعة اللوحة = الدوائر × (1 + الاحتياط) مقرّبة لأقرب مضاعف. الحمل التصميمي = الحمل المركب × معامل التباين؛ التيار = الحمل ÷ (الجهد × معامل القدرة).",
    params: [
      p("lights_per_circuit", "نقاط إنارة لكل دائرة", "نقطة", 10, 1, 30),
      p("sockets_per_circuit", "برايز لكل دائرة", "بريزة", 8, 1, 20),
      p("breaker_light", "قاطع دائرة الإنارة", "أمبير", 10, 6, 32),
      p("breaker_socket", "قاطع دائرة البرايز", "أمبير", 16, 10, 32),
      p("breaker_power", "قاطع البريزة الصاروخية", "أمبير", 20, 16, 40),
      p("breaker_ac", "قاطع وحدة التكييف", "أمبير", 20, 10, 40),
      p("spare_pct", "احتياط في اللوحة", "%", 20, 0, 100),
      p("ways_step", "مضاعفات سعة اللوحة", "خط", 6, 1, 12),
      p("ways_min", "أقل سعة للوحة", "خط", 12, 4, 72),
      p("rcd_per_panel", "قاطع تسرب أرضي (RCD) لكل لوحة", "عدد", 1, 0, 4),
      p("socket_w", "الحمل المحسوب لكل بريزة اعتيادية", "واط", 100, 0, 2000),
      p("diversity", "معامل التباين (الاستخدام المتزامن)", "—", 0.6, 0.2, 1),
      p("voltage", "جهد التغذية (طور واحد)", "فولت", 230, 100, 400),
      p("pf", "معامل القدرة", "—", 0.9, 0.5, 1),
    ],
    source: SRC.wiring,
  }),
  r({
    key: "elec.cables",
    category: "elec_lib",
    name: "الأسلاك والكيبلات ومقاطعها",
    materials: ["سلك 1.5 ملم²", "سلك 2.5 ملم²", "سلك 4 ملم²", "الكيبل الرئيسي"],
    unit: "م.ط",
    inputs: ["أطوال التمديد", "التيار التصميمي"],
    method:
      "طول السلك = طول الأنبوب × عدد الموصلات. مقطع الكيبل الرئيسي = أصغر مقطع سعته ≥ القاطع الرئيسي (من سعات الجدول أدناه). طوله = المسافة من المقياس إلى اللوحة الرئيسية؛ المغذيات = ارتفاع الطوابق + إضافة لكل لوحة فرعية.",
    params: [
      p("light_mm2", "مقطع أسلاك الإنارة", "ملم²", 1.5, 1, 6),
      p("socket_mm2", "مقطع أسلاك البرايز", "ملم²", 2.5, 1.5, 10),
      p("power_mm2", "مقطع أسلاك البرايز الصاروخية", "ملم²", 4, 2.5, 16),
      p("ac_mm2", "مقطع أسلاك التكييف", "ملم²", 4, 2.5, 16),
      p("feeder_mm2", "مقطع مغذي اللوحات الفرعية", "ملم²", 10, 4, 50),
      p("conductors", "عدد الموصلات (طور + نول + أرضي)", "سلك", 3, 2, 5),
      p("cap_10", "سعة كيبل 10 ملم²", "أمبير", 57, 10, 400),
      p("cap_16", "سعة كيبل 16 ملم²", "أمبير", 76, 10, 400),
      p("cap_25", "سعة كيبل 25 ملم²", "أمبير", 101, 10, 400),
      p("cap_35", "سعة كيبل 35 ملم²", "أمبير", 125, 10, 400),
      p("cap_50", "سعة كيبل 50 ملم²", "أمبير", 151, 10, 400),
      p("main_cable_m", "طول الكيبل من المقياس إلى اللوحة الرئيسية", "م", 15, 1, 300),
      p("feeder_extra_m", "إضافة لكل مغذي لوحة فرعية", "م", 5, 0, 100),
    ],
    wastePct: 10,
    source: SRC.wiring,
  }),
  r({
    key: "elec.layout",
    category: "elec_lib",
    name: "مسارات التمديد داخل البيت",
    materials: ["أنابيب كهربائية 20 ملم", "أنابيب كهربائية 25 ملم", "علب"],
    unit: "م.ط",
    inputs: ["مساحة الطابق", "أبعاد الفضاء", "ارتفاع الطابق"],
    method:
      "المسار من اللوحة إلى الفضاء = المعامل × √مساحة الطابق؛ داخل الفضاء: الإنارة بتباعد √(المساحة ÷ النقاط)، والبرايز على المحيط؛ النزلات = صافي الارتفاع − ارتفاع المفتاح أو البريزة.",
    params: [
      p("home_run_factor", "معامل المسار من اللوحة", "× √م²", 0.75, 0.1, 3),
      p("switch_h", "ارتفاع المفاتيح", "م", 1.3, 0.5, 2),
      p("socket_h", "ارتفاع البرايز", "م", 0.4, 0.1, 2),
      p("ac_h", "ارتفاع نقطة التكييف عن السقف", "م", 0.3, 0, 1),
      p("camera_run_m", "إضافة لكل كاميرا خارجية", "م", 5, 0, 50),
      p("tv_cabinet_factor", "معامل مسار التلفزيون والإنترنت إلى الكابينة", "× √م²", 1, 0.1, 3),
    ],
    wastePct: 10,
    source: SRC.wiring,
  }),
  r({
    key: "elec.ac",
    category: "elec_lib",
    name: "وحدات التكييف (سبلت)",
    materials: ["نقاط تكييف"],
    unit: "وحدة",
    inputs: ["مساحة الفضاء", "حمل التبريد لنوع الفضاء"],
    method: "عدد الوحدات = المساحة × حمل التبريد ÷ سعة الوحدة (تقريب للأعلى). القدرة الكهربائية للوحدة تدخل في الحمل الكلي.",
    params: [p("unit_w", "سعة التبريد للوحدة (1.5 طن تقريباً)", "واط", 5275, 1000, 30_000), p("input_w", "القدرة الكهربائية للوحدة", "واط", 1900, 200, 10_000)],
    source: SRC.wiring,
  }),
];

/* ───────────── التجهيزات الصحية والأنابيب ───────────── */

const fixture = (key: string, name: string, v: { supply: 0 | 1; hot: 0 | 1; drain: number; dfu: number; supplyM: number; drainM: number; fittings: number }) =>
  r({
    key: `fix.${key}`,
    category: "plumb_lib",
    name: `تجهيز صحي: ${name}`,
    materials: [name],
    unit: "عدد",
    inputs: ["عدد التجهيزات المستنتج من الفضاءات"],
    method: "لكل تجهيز: نقطة تغذية باردة (وحارة إن وُجدت)، وفرع صرف بالقطر المحدد، ووصلات. وحدات الصرف تحدد قطر الخط الرئيسي.",
    params: [
      p("supply", "تغذية ماء (1 نعم، 0 لا)", "رمز", v.supply, 0, 1),
      p("hot", "ماء حار (1 نعم، 0 لا)", "رمز", v.hot, 0, 1),
      p("drain_mm", "قطر فرع الصرف (0 = بدون صرف)", "ملم", v.drain, 0, 160),
      p("dfu", "وحدات الصرف (DFU)", "وحدة", v.dfu, 0, 20),
      p("supply_m", "طول فرع التغذية", "م", v.supplyM, 0, 20),
      p("drain_m", "طول فرع الصرف", "م", v.drainM, 0, 20),
      p("fittings", "وصلات لكل تجهيز", "قطعة", v.fittings, 0, 30),
    ],
    source: SRC.plumbing,
  });

export const plumbingLibraryRates: Rate[] = [
  fixture("wc", "مرحاض (مع سيفون)", { supply: 1, hot: 0, drain: 110, dfu: 4, supplyM: 1.5, drainM: 1.5, fittings: 4 }),
  fixture("basin", "مغسلة", { supply: 1, hot: 1, drain: 50, dfu: 1, supplyM: 1.5, drainM: 1.5, fittings: 5 }),
  fixture("shower", "شاور", { supply: 1, hot: 1, drain: 50, dfu: 2, supplyM: 2, drainM: 1.5, fittings: 5 }),
  fixture("sink", "مغسلة مطبخ", { supply: 1, hot: 1, drain: 50, dfu: 2, supplyM: 2, drainM: 2, fittings: 5 }),
  fixture("washer", "نقطة غسالة", { supply: 1, hot: 0, drain: 50, dfu: 2, supplyM: 1.5, drainM: 1.5, fittings: 3 }),
  fixture("floor_drain", "مصرف أرضي (فلور)", { supply: 0, hot: 0, drain: 50, dfu: 1, supplyM: 0, drainM: 1.5, fittings: 2 }),
  fixture("hose", "حنفية خدمة", { supply: 1, hot: 0, drain: 0, dfu: 0, supplyM: 3, drainM: 0, fittings: 3 }),
  r({
    key: "pipe.supply",
    category: "plumb_lib",
    name: "أنابيب التغذية وأقطارها",
    materials: ["أنابيب PPR", "صمامات", "خلاطات"],
    unit: "م.ط",
    inputs: ["التجهيزات لكل فضاء", "مساحة الطابق", "ارتفاعات الطوابق", "عمق الأرض"],
    method:
      "الفروع بالقطر الصغير = Σ طول فرع كل تجهيز (بارد، وحار للتجهيزات الحارة). التوزيع لكل فضاء رطب = المعامل × √مساحة الطابق (بارد، وحار إن وُجد). الصاعد الرئيسي من الخزان = مجموع الارتفاعات + إضافة. خط الماء الرئيسي = عمق الأرض أو √مساحة الأرضي + إضافة.",
    params: [
      p("branch_mm", "قطر الفروع", "ملم", 20, 16, 50),
      p("dist_mm", "قطر التوزيع داخل الطابق", "ملم", 25, 16, 63),
      p("main_mm", "قطر الصاعد والخط الرئيسي", "ملم", 32, 20, 90),
      p("dist_factor", "معامل مسار التوزيع لكل فضاء رطب", "× √م²", 0.6, 0.1, 3),
      p("riser_extra_m", "إضافة للصاعد (من الخزان)", "م", 4, 0, 50),
      p("main_extra_m", "إضافة لخط الماء الرئيسي", "م", 5, 0, 100),
      p("valves_per_space", "صمامات قطع لكل فضاء رطب", "عدد", 2, 0, 10),
      p("fittings_per_m", "وصلات لكل متر توزيع وصاعد", "قطعة/م", 0.4, 0, 5),
    ],
    wastePct: 10,
    source: SRC.plumbing,
  }),
  r({
    key: "pipe.drain",
    category: "plumb_lib",
    name: "أنابيب الصرف وأقطارها والمناهل",
    materials: ["أنابيب PVC", "مناهل تفتيش", "فتحات تنظيف"],
    unit: "م.ط",
    inputs: ["التجهيزات ووحدات الصرف", "ارتفاعات الطوابق", "عمق الأرض"],
    method:
      "الفروع بقطر كل تجهيز. النوازل = عدد الفضاءات الرطبة في الطوابق العليا (أعلى طابق منها) × (مجموع الارتفاعات + تهوية فوق السطح). قطر الخط الرئيسي = الصغير، أو الكبير إذا تجاوزت وحدات الصرف الحد. المناهل = الخط ÷ التباعد + 1 + منهل لكل نازل إضافي.",
    params: [
      p("stack_mm", "قطر النازل", "ملم", 110, 75, 160),
      p("main_small_mm", "قطر الخط الرئيسي", "ملم", 110, 75, 200),
      p("main_large_mm", "قطر الخط الرئيسي عند الأحمال الكبيرة", "ملم", 160, 110, 250),
      p("dfu_large", "وحدات الصرف التي يُكبَّر عندها الخط", "وحدة", 60, 5, 1000),
      p("vent_m", "تهوية النازل فوق السطح", "م", 1, 0, 5),
      p("main_extra_m", "إضافة للخط الرئيسي (للشارع أو البئر)", "م", 5, 0, 100),
      p("manhole_spacing_m", "المسافة بين المناهل", "م", 12, 3, 50),
      p("fittings_per_point", "وصلات صرف لكل نقطة", "قطعة", 3, 0, 20),
    ],
    wastePct: 10,
    source: SRC.plumbing,
  }),
  r({
    key: "plumb.water",
    category: "plumb_lib",
    name: "الخزانات والسخانات والمضخة",
    materials: ["خزان ماء", "سخان", "مضخة"],
    unit: "عدد",
    inputs: ["غرف النوم", "الحمامات"],
    method: "الساكنون = غرف النوم × الساكنين لكل غرفة (بحد أدنى). حجم الخزن = الساكنون × الاستهلاك اليومي × أيام الخزن؛ عدد الخزانات = الحجم ÷ سعة الخزان (تقريب للأعلى).",
    params: [
      p("min_persons", "أقل عدد ساكنين", "شخص", 4, 1, 50),
      p("liters_per_person", "الاستهلاك اليومي للشخص", "لتر", 150, 20, 1000),
      p("storage_days", "أيام الخزن", "يوم", 1, 0.5, 7),
      p("tank_l", "سعة الخزان الواحد", "لتر", 2000, 200, 20_000),
      p("heater_l", "سعة السخان", "لتر", 50, 10, 500),
      p("pump_w", "قدرة المضخة", "واط", 750, 100, 10_000),
    ],
    source: SRC.plumbing,
  }),
];

export const libraryRates: Rate[] = [...spaceRates, ...applianceRates, ...electricalLibraryRates, ...plumbingLibraryRates];
