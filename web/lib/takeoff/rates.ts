import type { GroupKey } from "./types";
import { libraryRates } from "./library";

/**
 * مكتبة المعدلات والمعادلات المركزية لحصر الكميات.
 *
 * - كل رقم هندسي يستخدمه المحرك موجود هنا فقط (لا أرقام مبعثرة في الواجهة أو في الحسابات).
 * - القيم أدناه «قيم ابتدائية» وليست قيماً قياسية معتمدة: كلها approved=false إلى أن يراجعها
 *   مهندس الإدارة ويعتمدها من لوحة الإدارة (/admin/takeoff-rates). التعديلات تُحفظ في قاعدة البيانات
 *   وتُدمج فوق هذه القيم، مع رفع رقم الإصدار وحفظ السجل.
 * - كل تقرير يحفظ لقطة من المعدلات التي حُسب بها، فلا يتغير تقرير صادر عند تعديل المكتبة لاحقاً.
 */

export type RateParam = { key: string; label: string; unit: string; value: number; min: number; max: number };

export type RateCategory = GroupKey | "mix" | "rooms" | "spaces" | "appliances" | "elec_lib" | "plumb_lib";

export type Rate = {
  key: string;
  category: RateCategory;
  /** اسم الفقرة أو المعدل */
  name: string;
  /** المواد المرتبطة */
  materials: string[];
  /** وحدة قياس الفقرة */
  unit: string;
  /** المدخلات التي يعتمد عليها */
  inputs: string[];
  /** طريقة الحساب */
  method: string;
  params: RateParam[];
  /** نسبة الهدر % (0 إذا لا ينطبق) */
  wastePct: number;
  /** مصدر المعدل أو المرجع الهندسي */
  source: string;
  approved: boolean;
  updatedAt: string;
  version: number;
};

export const rateCategoryTitles: Record<RateCategory, string> = {
  mix: "الخلطات المرجعية (الخرسانة والمونة)",
  rooms: "الفراغات النموذجية (حمام، مطبخ)",
  structure: "الأساسات والهيكل والحديد",
  masonry: "البناء والطابوق",
  plaster: "اللبخ",
  tiling: "الأرضيات والسيراميك",
  paint: "الصبغ والمعجون",
  insulation: "العزل",
  openings: "الأبواب والشبابيك",
  electrical: "الكهرباء",
  plumbing: "الصحيات والمجاري",
  extras: "الواجهة والأعمال الإضافية",
  spaces: "مكتبة البيانات الهندسية: أنواع الفضاءات ومتطلباتها الكهربائية والصحية",
  appliances: "مكتبة البيانات الهندسية: الأجهزة وأحمالها",
  elec_lib: "مكتبة البيانات الهندسية: الإنارة والدوائر والأسلاك والكيبلات",
  plumb_lib: "مكتبة البيانات الهندسية: التجهيزات الصحية والأنابيب وأقطارها",
};

const DATE = "2026-12-07";

const SRC = {
  practice:
    "قيمة ابتدائية مأخوذة من الممارسة الشائعة في التقديرات الأولية للبيوت السكنية في العراق. ليست قيمة قياسية: تحتاج مراجعة واعتماد مهندس الإدارة وتُعدّل حسب المشروع.",
  dryVolume:
    "طريقة الحجم الجاف (Dry Volume Method) المستخدمة في كتب التخمين وحساب الكميات. نسب الخلطة ومعامل الحجم الجاف قابلة للتعديل حسب المواصفة المعتمدة.",
  geometry: "حساب هندسي مباشر من أبعاد الوحدة وسماكة المفصل. الأبعاد قابلة للتعديل حسب الوحدة المستخدمة فعلياً.",
  maker: "معدل استهلاك تقريبي من النشرات الفنية للمصنّعين ويختلف حسب المنتج. يُعدّل حسب المنتج المعتمد.",
};

const p = (key: string, label: string, unit: string, value: number, min = 0, max = 100_000): RateParam => ({ key, label, unit, value, min, max });

type RateDef = Omit<Rate, "approved" | "updatedAt" | "version" | "source"> & { source?: string };
const r = (d: RateDef): Rate => ({ source: SRC.practice, ...d, approved: false, updatedAt: DATE, version: 1 });

const mixParams = (c: number, s: number, g: number | null, dry: number) => [
  p("cement", "حصة السمنت", "جزء", c, 0.1, 20),
  p("sand", "حصة الرمل", "جزء", s, 0.1, 20),
  ...(g === null ? [] : [p("gravel", "حصة الحصى", "جزء", g, 0.1, 20)]),
  p("dry_factor", "معامل الحجم الجاف", "—", dry, 1, 2),
  p("cement_density", "كثافة السمنت", "كغم/م³", 1440, 1000, 2000),
  p("bag_kg", "وزن كيس السمنت", "كغم", 50, 10, 100),
];

const coreRates: Rate[] = [
  /* ───────── الخلطات ───────── */
  r({
    key: "mix.concrete.structural",
    category: "mix",
    name: "خرسانة إنشائية — خلط موقعي",
    materials: ["سمنت", "رمل", "حصى"],
    unit: "م³",
    inputs: ["حجم الخرسانة"],
    method: "الحجم الجاف = الحجم × المعامل؛ السمنت = الحجم الجاف × (حصته ÷ مجموع الحصص) × الكثافة ÷ وزن الكيس؛ الرمل والحصى بالحصص نفسها.",
    params: mixParams(1, 1.5, 3, 1.54),
    wastePct: 5,
    source: SRC.dryVolume,
  }),
  r({
    key: "mix.concrete.lean",
    category: "mix",
    name: "خرسانة نظافة (تسوية تحت الأسس)",
    materials: ["سمنت", "رمل", "حصى"],
    unit: "م³",
    inputs: ["حجم خرسانة النظافة"],
    method: "طريقة الحجم الجاف نفسها بخلطة أضعف.",
    params: mixParams(1, 3, 6, 1.54),
    wastePct: 5,
    source: SRC.dryVolume,
  }),
  r({
    key: "mix.concrete.ready",
    category: "mix",
    name: "خرسانة جاهزة (معمل)",
    materials: ["خرسانة جاهزة"],
    unit: "م³",
    inputs: ["حجم الخرسانة"],
    method: "الحجم × (1 + الهدر). مكونات الخلطة مسؤولية المعمل حسب الصنف المطلوب.",
    params: [],
    wastePct: 3,
  }),
  r({
    key: "mix.mortar.masonry",
    category: "mix",
    name: "مونة البناء (سمنت ورمل)",
    materials: ["سمنت", "رمل"],
    unit: "م³",
    inputs: ["حجم المونة المحسوب من الجدران"],
    method: "طريقة الحجم الجاف للمونة.",
    params: mixParams(1, 3, null, 1.27),
    wastePct: 10,
    source: SRC.dryVolume,
  }),
  r({
    key: "mix.mortar.plaster",
    category: "mix",
    name: "مونة اللبخ السمنتي",
    materials: ["سمنت", "رمل"],
    unit: "م³",
    inputs: ["مساحة اللبخ", "السماكة"],
    method: "الحجم = المساحة × السماكة؛ ثم طريقة الحجم الجاف.",
    params: mixParams(1, 4, null, 1.27),
    wastePct: 10,
    source: SRC.dryVolume,
  }),
  r({
    key: "mix.mortar.bedding",
    category: "mix",
    name: "مونة فرش البلاط",
    materials: ["سمنت", "رمل"],
    unit: "م³",
    inputs: ["مساحة الأرضيات", "سماكة الفرشة"],
    method: "الحجم = المساحة × سماكة الفرشة؛ ثم طريقة الحجم الجاف.",
    params: [...mixParams(1, 4, null, 1.27), p("thickness_m", "سماكة الفرشة", "م", 0.03, 0.01, 0.1)],
    wastePct: 5,
    source: SRC.dryVolume,
  }),
  r({
    key: "mix.gypsum",
    category: "mix",
    name: "لبخ الجص",
    materials: ["جص"],
    unit: "م²",
    inputs: ["مساحة اللبخ", "السماكة"],
    method: "الجص = المساحة × السماكة بالسنتيمتر × الاستهلاك لكل سم؛ الأكياس = الوزن ÷ وزن الكيس.",
    params: [p("kg_per_m2_cm", "استهلاك الجص لكل 1 سم", "كغم/م²", 10, 1, 30), p("bag_kg", "وزن كيس الجص", "كغم", 25, 5, 60)],
    wastePct: 10,
    source: SRC.maker,
  }),

  /* ───────── الفراغات النموذجية ───────── */
  r({
    key: "room.bathroom",
    category: "rooms",
    name: "حمام نموذجي",
    materials: [],
    unit: "عدد",
    inputs: ["عدد الحمامات"],
    method: "يُستخدم عند عدم توفر مخطط: لتقدير تكسية الجدران والعزل والصحيات.",
    params: [p("floor_m2", "مساحة أرضية الحمام", "م²", 4.5, 1, 40), p("perimeter_m", "محيط جدران الحمام", "م", 8.6, 3, 40), p("door_m2", "مساحة باب الحمام", "م²", 1.6, 0.5, 5)],
    wastePct: 0,
  }),
  r({
    key: "room.kitchen",
    category: "rooms",
    name: "مطبخ نموذجي",
    materials: [],
    unit: "عدد",
    inputs: ["عدد المطابخ"],
    method: "طول الجدران المكسوّة في المطبخ (خلف الكاونتر) لكل مطبخ.",
    params: [p("tiled_wall_m", "طول الجدار المكسو", "م", 6, 1, 40)],
    wastePct: 0,
  }),

  /* ───────── الأساسات والهيكل ───────── */
  r({
    key: "struct.found.isolated",
    category: "structure",
    name: "أسس منفصلة مع ميدات (رباطات)",
    materials: ["خرسانة"],
    unit: "م³",
    inputs: ["مساحة الطابق الأرضي"],
    method: "الحجم = مساحة الطابق الأرضي × المعدل (تقدير عند عدم توفر مخطط الأسس).",
    params: [p("m3_per_m2", "خرسانة لكل م² من مساحة الأرضي", "م³/م²", 0.18, 0.02, 1)],
    wastePct: 0,
  }),
  r({
    key: "struct.found.strip",
    category: "structure",
    name: "أسس شريطية",
    materials: ["خرسانة"],
    unit: "م³",
    inputs: ["مساحة الطابق الأرضي"],
    method: "الحجم = مساحة الطابق الأرضي × المعدل.",
    params: [p("m3_per_m2", "خرسانة لكل م² من مساحة الأرضي", "م³/م²", 0.22, 0.02, 1)],
    wastePct: 0,
  }),
  r({
    key: "struct.found.raft",
    category: "structure",
    name: "أساس حصيرة (رافت)",
    materials: ["خرسانة"],
    unit: "م³",
    inputs: ["أبعاد الطابق الأرضي"],
    method: "الحجم = (الطول + 2×البروز) × (العرض + 2×البروز) × السماكة.",
    params: [p("thickness_m", "سماكة الحصيرة", "م", 0.5, 0.2, 2), p("projection_m", "بروز الحصيرة خارج البناء", "م", 0.5, 0, 3)],
    wastePct: 0,
  }),
  r({
    key: "struct.blinding",
    category: "structure",
    name: "خرسانة النظافة",
    materials: ["خرسانة نظافة"],
    unit: "م³",
    inputs: ["مساحة الأسس"],
    method: "المساحة تحت الأسس × السماكة. للأسس المنفصلة والشريطية تُقدّر المساحة نسبةً من مساحة الأرضي.",
    params: [
      p("thickness_m", "السماكة", "م", 0.1, 0.03, 0.3),
      p("ratio_isolated", "نسبة مساحة الأسس المنفصلة من الأرضي", "—", 0.45, 0.05, 1.5),
      p("ratio_strip", "نسبة مساحة الأسس الشريطية من الأرضي", "—", 0.6, 0.05, 1.5),
    ],
    wastePct: 0,
  }),
  r({
    key: "struct.slab_on_grade",
    category: "structure",
    name: "أرضية خرسانية للطابق الأرضي",
    materials: ["خرسانة"],
    unit: "م³",
    inputs: ["مساحة الطابق الأرضي"],
    method: "الحجم = مساحة الأرضي × السماكة.",
    params: [p("thickness_m", "السماكة", "م", 0.1, 0.05, 0.4)],
    wastePct: 0,
  }),
  r({
    key: "struct.columns",
    category: "structure",
    name: "الأعمدة",
    materials: ["خرسانة"],
    unit: "م³",
    inputs: ["مساحة كل طابق", "ارتفاع كل طابق"],
    method: "الحجم = مساحة الطابق × المعدل × (ارتفاع الطابق ÷ الارتفاع المرجعي)، لكل طابق.",
    params: [p("m3_per_m2", "خرسانة أعمدة لكل م² من مساحة الطابق", "م³/م²", 0.025, 0.005, 0.2), p("ref_height_m", "الارتفاع المرجعي للمعدل", "م", 3, 2, 6)],
    wastePct: 0,
  }),
  r({
    key: "struct.beams",
    category: "structure",
    name: "الجسور",
    materials: ["خرسانة"],
    unit: "م³",
    inputs: ["مساحة السقوف"],
    method: "الحجم = مساحة السقف × المعدل (الجزء النازل من الجسور تحت السقف).",
    params: [p("m3_per_m2", "خرسانة جسور لكل م² سقف", "م³/م²", 0.035, 0.005, 0.2)],
    wastePct: 0,
  }),
  r({
    key: "struct.slab.solid",
    category: "structure",
    name: "سقف مصمت",
    materials: ["خرسانة"],
    unit: "م³",
    inputs: ["مساحة السقف", "سماكة السقف"],
    method: "الحجم = مساحة السقف × السماكة.",
    params: [p("thickness_m", "السماكة الافتراضية", "م", 0.15, 0.08, 0.5)],
    wastePct: 0,
  }),
  r({
    key: "struct.slab.hordi",
    category: "structure",
    name: "سقف هوردي (بلوك)",
    materials: ["خرسانة", "بلوك هوردي"],
    unit: "م³",
    inputs: ["مساحة السقف"],
    method: "الخرسانة = المساحة × الخرسانة المكافئة لكل م²؛ البلوك = المساحة × عدد البلوك لكل م².",
    params: [
      p("concrete_m3_per_m2", "خرسانة مكافئة لكل م²", "م³/م²", 0.11, 0.05, 0.4),
      p("blocks_per_m2", "بلوك هوردي لكل م²", "قطعة/م²", 8.5, 1, 20),
      p("thickness_m", "السماكة الكلية للسقف", "م", 0.25, 0.15, 0.6),
    ],
    wastePct: 0,
  }),
  r({
    key: "struct.slab.ribbed",
    category: "structure",
    name: "سقف معصّب",
    materials: ["خرسانة"],
    unit: "م³",
    inputs: ["مساحة السقف"],
    method: "الخرسانة = المساحة × الخرسانة المكافئة لكل م².",
    params: [p("concrete_m3_per_m2", "خرسانة مكافئة لكل م²", "م³/م²", 0.13, 0.05, 0.4), p("thickness_m", "السماكة الكلية للسقف", "م", 0.3, 0.15, 0.6)],
    wastePct: 0,
  }),
  r({
    key: "struct.stairs",
    category: "structure",
    name: "الدرج الخرساني",
    materials: ["خرسانة"],
    unit: "م³",
    inputs: ["عدد الطوابق", "وجود درج للسطح"],
    method: "الحجم = عدد القلبات (درج بين كل طابقين) × الخرسانة لكل قلبة.",
    params: [p("m3_per_flight", "خرسانة لكل قلبة درج (طابق)", "م³", 2, 0.5, 10)],
    wastePct: 0,
  }),
  ...(
    [
      ["steel.foundation", "حديد الأسس المنفصلة والشريطية", 80],
      ["steel.raft", "حديد الحصيرة", 100],
      ["steel.column", "حديد الأعمدة", 160],
      ["steel.beam", "حديد الجسور", 130],
      ["steel.slab_solid", "حديد السقف المصمت", 90],
      ["steel.slab_ribbed", "حديد السقف الهوردي أو المعصّب", 110],
      ["steel.stairs", "حديد الدرج", 90],
    ] as const
  ).map(([key, name, v]) =>
    r({
      key,
      category: "structure",
      name,
      materials: ["حديد تسليح"],
      unit: "كغم",
      inputs: ["حجم خرسانة العنصر"],
      method: "الحديد = حجم خرسانة العنصر × معدل الحديد الخاص بهذا العنصر.",
      params: [p("kg_per_m3", "كغم حديد لكل م³ خرسانة", "كغم/م³", v, 10, 400)],
      wastePct: 3,
    }),
  ),
  r({
    key: "steel.slab_on_grade",
    category: "structure",
    name: "شبكة حديد الأرضية الخرسانية",
    materials: ["حديد تسليح"],
    unit: "كغم",
    inputs: ["مساحة الأرضية"],
    method: "الحديد = المساحة × الوزن لكل م².",
    params: [p("kg_per_m2", "كغم لكل م²", "كغم/م²", 3, 0, 30)],
    wastePct: 3,
  }),

  /* ───────── البناء ───────── */
  r({
    key: "masonry.unit.brick",
    category: "masonry",
    name: "طابوق (جفقيم)",
    materials: ["طابوق", "مونة البناء"],
    unit: "م²",
    inputs: ["مساحة الجدران الصافية", "سماكة الجدار"],
    method: "عدد الطابوق في م³ = 1 ÷ ((الطول+المفصل)×(العرض+المفصل)×(الارتفاع+المفصل))؛ في م² = ذلك × السماكة. المونة = حجم الجدار − حجم الطابوق.",
    params: [
      p("length", "طول الطابوقة", "م", 0.24, 0.05, 1),
      p("width", "عرض الطابوقة", "م", 0.115, 0.05, 0.5),
      p("height", "ارتفاع الطابوقة", "م", 0.075, 0.03, 0.5),
      p("joint", "سماكة المفصل", "م", 0.01, 0, 0.03),
    ],
    wastePct: 5,
    source: SRC.geometry,
  }),
  r({
    key: "masonry.unit.block",
    category: "masonry",
    name: "بلوك كونكريتي",
    materials: ["بلوك", "مونة البناء"],
    unit: "م²",
    inputs: ["مساحة الجدران الصافية", "سماكة الجدار"],
    method: "عدد البلوك في م² = 1 ÷ ((الطول+المفصل)×(الارتفاع+المفصل)). المونة = حجم المفاصل × نسبة الامتلاء (البلوك المجوف يُفرش على الجدران الخارجية للبلوكة).",
    params: [
      p("length", "طول البلوكة", "م", 0.4, 0.1, 1),
      p("height", "ارتفاع البلوكة", "م", 0.2, 0.05, 0.5),
      p("joint", "سماكة المفصل", "م", 0.01, 0, 0.03),
      p("fill", "نسبة امتلاء المفصل", "—", 0.5, 0.1, 1),
    ],
    wastePct: 5,
    source: SRC.geometry,
  }),
  r({
    key: "masonry.unit.thermostone",
    category: "masonry",
    name: "ثرمستون",
    materials: ["ثرمستون", "مادة لاصقة أو مونة"],
    unit: "م²",
    inputs: ["مساحة الجدران الصافية", "سماكة الجدار", "نوع الربط"],
    method: "عدد الوحدات في م² = 1 ÷ ((الطول+المفصل)×(الارتفاع+المفصل)). اللاصق = حجم الجدار × الاستهلاك لكل م³.",
    params: [
      p("length", "طول الوحدة", "م", 0.6, 0.1, 1.5),
      p("height", "ارتفاع الوحدة", "م", 0.2, 0.05, 0.6),
      p("joint", "سماكة المفصل (لاصق)", "م", 0.003, 0, 0.03),
      p("adhesive_kg_per_m3", "لاصق لكل م³ جدار", "كغم/م³", 25, 1, 200),
      p("adhesive_bag_kg", "وزن كيس اللاصق", "كغم", 25, 5, 60),
    ],
    wastePct: 3,
    source: SRC.maker,
  }),
  r({
    key: "masonry.partitions",
    category: "masonry",
    name: "أطوال الجدران الداخلية حسب كثافة التقسيمات",
    materials: [],
    unit: "م.ط",
    inputs: ["مساحة كل طابق", "طبيعة التقسيمات"],
    method: "طول الجدران الداخلية = مساحة الطابق × المعدل المختار (تقدير عند عدم توفر مخطط).",
    params: [
      p("low", "تقسيمات قليلة", "م.ط/م²", 0.35, 0.05, 2),
      p("medium", "تقسيمات متوسطة", "م.ط/م²", 0.5, 0.05, 2),
      p("high", "تقسيمات كثيرة", "م.ط/م²", 0.65, 0.05, 2),
    ],
    wastePct: 0,
  }),
  r({
    key: "masonry.parapet",
    category: "masonry",
    name: "ستارة السطح",
    materials: [],
    unit: "م²",
    inputs: ["محيط السطح"],
    method: "المساحة = محيط السطح × ارتفاع الستارة.",
    params: [p("height_m", "ارتفاع الستارة", "م", 1, 0, 3)],
    wastePct: 0,
  }),

  /* ───────── الأبواب والشبابيك ───────── */
  r({
    key: "openings.sizes",
    category: "openings",
    name: "الأبعاد النموذجية للفتحات",
    materials: [],
    unit: "م²",
    inputs: ["أعداد الأبواب والشبابيك"],
    method: "تُستخدم عند عدم إدخال الأبعاد الفعلية: المساحة = العدد × العرض × الارتفاع.",
    params: [
      p("ext_door_w", "عرض الباب الخارجي", "م", 1.2, 0.6, 6),
      p("ext_door_h", "ارتفاع الباب الخارجي", "م", 2.4, 1.8, 5),
      p("int_door_w", "عرض الباب الداخلي", "م", 0.9, 0.6, 3),
      p("int_door_h", "ارتفاع الباب الداخلي", "م", 2.2, 1.8, 4),
      p("window_w", "عرض الشباك", "م", 1.5, 0.3, 6),
      p("window_h", "ارتفاع الشباك", "م", 1.4, 0.3, 4),
    ],
    wastePct: 0,
  }),
  r({
    key: "openings.estimate",
    category: "openings",
    name: "تقدير أعداد الفتحات عند عدم إدخالها",
    materials: [],
    unit: "عدد",
    inputs: ["مساحة البناء الإجمالية"],
    method: "العدد = المساحة ÷ 100 × المعدل (تقريباً لأقرب عدد صحيح).",
    params: [
      p("int_doors_per_100m2", "أبواب داخلية لكل 100 م²", "عدد", 5, 0, 30),
      p("windows_per_100m2", "شبابيك لكل 100 م²", "عدد", 5, 0, 30),
      p("ext_doors", "أبواب خارجية للبيت", "عدد", 2, 0, 20),
    ],
    wastePct: 0,
  }),
  r({
    key: "openings.lintel",
    category: "openings",
    name: "الأعتاب فوق الفتحات",
    materials: [],
    unit: "م.ط",
    inputs: ["عرض الفتحات وعددها"],
    method: "طول العتبة = عرض الفتحة + 2 × طول الارتكاز.",
    params: [p("bearing_m", "طول الارتكاز في كل جهة", "م", 0.2, 0, 1)],
    wastePct: 0,
  }),

  /* ───────── اللبخ ───────── */
  r({
    key: "plaster.internal",
    category: "plaster",
    name: "لبخ الجدران الداخلية",
    materials: ["جص أو مونة سمنتية"],
    unit: "م²",
    inputs: ["مساحة الجدران الداخلية (وجهان)", "الوجه الداخلي للجدران الخارجية"],
    method: "المساحة من حساب الجدران بعد خصم الفتحات؛ الحجم = المساحة × السماكة.",
    params: [p("thickness_m", "السماكة الافتراضية", "م", 0.015, 0.005, 0.05)],
    wastePct: 10,
  }),
  r({
    key: "plaster.external",
    category: "plaster",
    name: "لبخ الجدران الخارجية",
    materials: ["مونة سمنتية"],
    unit: "م²",
    inputs: ["الوجه الخارجي للجدران الخارجية", "ستارة السطح"],
    method: "المساحة = محيط كل طابق × ارتفاعه − الفتحات الخارجية + وجها الستارة.",
    params: [p("thickness_m", "السماكة الافتراضية", "م", 0.02, 0.005, 0.06)],
    wastePct: 10,
  }),
  r({
    key: "plaster.ceiling",
    category: "plaster",
    name: "لبخ السقوف",
    materials: ["جص أو مونة سمنتية"],
    unit: "م²",
    inputs: ["مساحة السقوف"],
    method: "المساحة = مساحة كل طابق − مساحة مقطع الجدران.",
    params: [p("thickness_m", "السماكة الافتراضية", "م", 0.015, 0.005, 0.05)],
    wastePct: 10,
  }),

  /* ───────── الأرضيات والسيراميك ───────── */
  r({
    key: "tiling.floor",
    category: "tiling",
    name: "بلاط الأرضيات",
    materials: ["سيراميك أو بورسلين", "غراء", "ترويبة"],
    unit: "م²",
    inputs: ["مساحة الطوابق", "مقطع الجدران"],
    method: "المساحة الصافية = مساحة الطابق − مساحة مقطع الجدران؛ عدد القطع = المساحة مع الهدر ÷ مساحة القطعة.",
    params: [],
    wastePct: 7,
  }),
  r({
    key: "tiling.wall",
    category: "tiling",
    name: "تكسية الجدران (حمامات ومطابخ)",
    materials: ["سيراميك", "غراء", "ترويبة"],
    unit: "م²",
    inputs: ["عدد الحمامات والمطابخ", "ارتفاع التكسية"],
    method: "الحمام: المحيط × ارتفاع التكسية − الباب؛ المطبخ: طول الجدار المكسو × ارتفاع التكسية.",
    params: [],
    wastePct: 10,
  }),
  r({
    key: "tiling.stairs",
    category: "tiling",
    name: "تغليف الدرج",
    materials: ["مرمر أو سيراميك أو حلان"],
    unit: "م²",
    inputs: ["عدد قلبات الدرج"],
    method: "المساحة = عدد القلبات × مساحة التغليف لكل قلبة (النائمة والقائمة).",
    params: [p("m2_per_flight", "مساحة التغليف لكل قلبة", "م²", 9, 1, 40)],
    wastePct: 12,
  }),
  r({
    key: "tiling.skirting",
    category: "tiling",
    name: "الوزرة",
    materials: ["وزرة"],
    unit: "م.ط",
    inputs: ["أطوال الجدران", "عرض الأبواب"],
    method: "الطول = وجها الجدران الداخلية + الوجه الداخلي للخارجية − عرض الأبواب − الجدران المكسوة.",
    params: [],
    wastePct: 10,
  }),
  r({
    key: "tiling.adhesive",
    category: "tiling",
    name: "غراء السيراميك",
    materials: ["غراء"],
    unit: "كغم",
    inputs: ["مساحة البلاط"],
    method: "الغراء = المساحة × الاستهلاك لكل م²؛ الأكياس = الوزن ÷ وزن الكيس.",
    params: [p("kg_per_m2", "استهلاك الغراء", "كغم/م²", 5, 1, 15), p("bag_kg", "وزن كيس الغراء", "كغم", 25, 5, 50)],
    wastePct: 5,
    source: SRC.maker,
  }),
  r({
    key: "tiling.grout",
    category: "tiling",
    name: "الترويبة",
    materials: ["ترويبة"],
    unit: "كغم",
    inputs: ["مساحة البلاط"],
    method: "الترويبة = المساحة × الاستهلاك لكل م² (يعتمد على مقاس القطعة وعرض الفاصل).",
    params: [p("kg_per_m2", "استهلاك الترويبة", "كغم/م²", 0.4, 0.05, 3)],
    wastePct: 5,
    source: SRC.maker,
  }),

  /* ───────── الصبغ ───────── */
  r({
    key: "paint.interior",
    category: "paint",
    name: "صبغ داخلي (أمولشن)",
    materials: ["صبغ داخلي"],
    unit: "م²",
    inputs: ["مساحة اللبخ الداخلي", "عدد الأوجه"],
    method: "الكمية = المساحة × الاستهلاك لكل م² لكل وجه × عدد الأوجه.",
    params: [p("l_per_m2_coat", "لتر لكل م² للوجه الواحد", "لتر/م²", 0.1, 0.02, 0.5)],
    wastePct: 5,
    source: SRC.maker,
  }),
  r({
    key: "paint.exterior",
    category: "paint",
    name: "صبغ خارجي",
    materials: ["صبغ خارجي"],
    unit: "م²",
    inputs: ["مساحة اللبخ الخارجي", "عدد الأوجه"],
    method: "الكمية = المساحة × الاستهلاك لكل م² لكل وجه × عدد الأوجه.",
    params: [p("l_per_m2_coat", "لتر لكل م² للوجه الواحد", "لتر/م²", 0.12, 0.02, 0.5)],
    wastePct: 5,
    source: SRC.maker,
  }),
  r({
    key: "paint.primer",
    category: "paint",
    name: "أساس (برايمر)",
    materials: ["أساس"],
    unit: "م²",
    inputs: ["مساحة الصبغ"],
    method: "الكمية = المساحة × الاستهلاك (وجه واحد).",
    params: [p("l_per_m2", "لتر لكل م²", "لتر/م²", 0.08, 0.02, 0.5)],
    wastePct: 5,
    source: SRC.maker,
  }),
  r({
    key: "paint.putty",
    category: "paint",
    name: "معجون",
    materials: ["معجون"],
    unit: "م²",
    inputs: ["مساحة الصبغ الداخلي", "عدد أوجه المعجون"],
    method: "الكمية = المساحة × الاستهلاك لكل وجه × عدد الأوجه.",
    params: [p("kg_per_m2_coat", "كغم لكل م² للوجه الواحد", "كغم/م²", 0.5, 0.1, 3)],
    wastePct: 5,
    source: SRC.maker,
  }),

  /* ───────── العزل ───────── */
  r({
    key: "insul.membrane",
    category: "insulation",
    name: "عزل رولات بيتومينية",
    materials: ["رولات عزل", "برايمر بيتوميني"],
    unit: "م²",
    inputs: ["مساحة العزل"],
    method: "عدد الرولات = المساحة × (1 + التراكب) ÷ مساحة الرول؛ البرايمر = المساحة × الاستهلاك.",
    params: [p("roll_m2", "مساحة الرول", "م²", 10, 1, 50), p("overlap", "نسبة التراكب", "—", 0.12, 0, 0.5), p("primer_l_per_m2", "برايمر لكل م²", "لتر/م²", 0.25, 0, 2)],
    wastePct: 5,
    source: SRC.maker,
  }),
  r({
    key: "insul.liquid",
    category: "insulation",
    name: "عزل سائل (بيتوميني أو بولي يوريثان)",
    materials: ["مادة عزل سائلة"],
    unit: "م²",
    inputs: ["مساحة العزل"],
    method: "الكمية = المساحة × الاستهلاك لكل وجه × عدد الأوجه.",
    params: [p("kg_per_m2_coat", "كغم لكل م² للوجه", "كغم/م²", 1, 0.1, 5), p("coats", "عدد الأوجه", "وجه", 2, 1, 5)],
    wastePct: 5,
    source: SRC.maker,
  }),
  r({
    key: "insul.cementitious",
    category: "insulation",
    name: "عزل سمنتي",
    materials: ["مادة عزل سمنتية"],
    unit: "م²",
    inputs: ["مساحة العزل"],
    method: "الكمية = المساحة × الاستهلاك لكل م².",
    params: [p("kg_per_m2", "كغم لكل م²", "كغم/م²", 3, 0.5, 10)],
    wastePct: 5,
    source: SRC.maker,
  }),
  r({
    key: "insul.areas",
    category: "insulation",
    name: "مساحات العزل المشتقة",
    materials: [],
    unit: "م²",
    inputs: ["مساحة السطح", "محيط السطح", "عدد الحمامات"],
    method: "السطح = مساحة السطح + المحيط × ارتفاع القلبة؛ الحمام = أرضية الحمام + المحيط × ارتفاع القلبة؛ الخزان = مساحة أوجه مكعب بالحجم المحدد.",
    params: [
      p("roof_upturn_m", "ارتفاع قلبة العزل على الستارة", "م", 0.3, 0, 1),
      p("bath_upturn_m", "ارتفاع قلبة العزل في الحمام", "م", 0.3, 0, 2),
      p("tank_volume_m3", "حجم الخزان الأرضي الافتراضي", "م³", 6, 1, 100),
    ],
    wastePct: 0,
  }),

  /* ───────── الكهرباء ───────── */
  r({
    key: "elec.estimate",
    category: "electrical",
    name: "تقدير النقاط عند عدم إدخالها",
    materials: [],
    unit: "نقطة",
    inputs: ["مساحة البناء الإجمالية"],
    method: "عدد النقاط = المساحة × المعدل لكل م² (تقدير عند عدم إدخال العدد).",
    params: [
      p("lighting", "إنارة لكل م²", "نقطة/م²", 0.12, 0, 2),
      p("sockets", "برايز اعتيادية لكل م²", "نقطة/م²", 0.1, 0, 2),
      p("power", "برايز صاروخية لكل م²", "نقطة/م²", 0.02, 0, 1),
      p("tv", "تلفزيون لكل م²", "نقطة/م²", 0.01, 0, 1),
      p("data", "إنترنت لكل م²", "نقطة/م²", 0.01, 0, 1),
      p("ac", "تكييف لكل م²", "نقطة/م²", 0.025, 0, 1),
    ],
    wastePct: 0,
  }),
  r({
    key: "elec.runs",
    category: "electrical",
    name: "متوسط طول التمديد لكل نقطة",
    materials: ["أنابيب كهربائية"],
    unit: "م.ط",
    inputs: ["عدد النقاط حسب النوع"],
    method: "طول الأنبوب = عدد النقاط × متوسط طول التمديد لنوعها. عدد النقاط وحده لا يحدد الأطوال الفعلية، لذا النتيجة تقديرية.",
    params: [
      p("lighting", "نقطة إنارة", "م", 6, 1, 50),
      p("sockets", "بريزة اعتيادية", "م", 7, 1, 50),
      p("power", "بريزة صاروخية", "م", 10, 1, 80),
      p("ac", "نقطة تكييف", "م", 12, 1, 80),
      p("tv", "نقطة تلفزيون", "م", 12, 1, 80),
      p("data", "نقطة إنترنت", "م", 12, 1, 80),
      p("camera", "كاميرا", "م", 20, 1, 150),
      p("feeder", "مغذي لوحة فرعية", "م", 15, 1, 200),
    ],
    wastePct: 10,
  }),
  r({
    key: "elec.wiring",
    category: "electrical",
    name: "الأسلاك والدوائر",
    materials: ["أسلاك 1.5 ملم²", "أسلاك 2.5 ملم²", "أسلاك 4 ملم²", "قواطع"],
    unit: "م.ط",
    inputs: ["أطوال الأنابيب"],
    method: "طول السلك = طول الأنبوب × عدد الموصلات (طور + نول + أرضي)؛ الدوائر = عدد النقاط ÷ النقاط لكل دائرة.",
    params: [
      p("conductors", "عدد الموصلات في التمديد", "سلك", 3, 2, 5),
      p("lights_per_circuit", "نقاط إنارة لكل دائرة", "نقطة", 10, 1, 30),
      p("sockets_per_circuit", "برايز لكل دائرة", "نقطة", 8, 1, 30),
      p("switch_per_light", "مفاتيح لكل نقطة إنارة", "عدد", 0.6, 0.1, 2),
    ],
    wastePct: 10,
  }),

  /* ───────── الصحيات ───────── */
  r({
    key: "plumb.fixtures",
    category: "plumbing",
    name: "تقدير التجهيزات من عدد الحمامات",
    materials: [],
    unit: "عدد",
    inputs: ["عدد الحمامات"],
    method: "عند عدم إدخال العدد: التجهيز = عدد الحمامات × المعدل.",
    params: [p("wc_per_bath", "مرحاض لكل حمام", "عدد", 1, 0, 3), p("basin_per_bath", "مغسلة لكل حمام", "عدد", 1, 0, 3), p("shower_per_bath", "شاور لكل حمام", "عدد", 1, 0, 3), p("geyser_per_bath", "گيزر لكل حمام", "عدد", 1, 0, 3)],
    wastePct: 0,
  }),
  r({
    key: "plumb.supply",
    category: "plumbing",
    name: "أنابيب التغذية (بارد وحار)",
    materials: ["أنابيب PPR 20 ملم", "أنابيب PPR 25 ملم", "وصلات وصمامات"],
    unit: "م.ط",
    inputs: ["عدد التجهيزات", "عدد الطوابق وارتفاعاتها"],
    method: "الفرعي = عدد النقاط × متوسط الطول (بارد لكل التجهيزات، وحار للمغاسل والشاورات والمطابخ)؛ الصاعد = مجموع ارتفاعات الطوابق × عدد الصواعد.",
    params: [
      p("cold_m", "طول بارد لكل تجهيز", "م", 5, 1, 30),
      p("hot_m", "طول حار لكل تجهيز", "م", 5, 1, 30),
      p("risers", "عدد الصواعد الرئيسية", "عدد", 2, 1, 10),
      p("fittings_per_fixture", "وصلات لكل تجهيز", "قطعة", 6, 1, 30),
    ],
    wastePct: 10,
  }),
  r({
    key: "plumb.drain",
    category: "plumbing",
    name: "أنابيب الصرف والمجاري",
    materials: ["أنابيب PVC 50 ملم", "أنابيب PVC 110 ملم", "مناهل", "فلورات (مصارف أرضية)"],
    unit: "م.ط",
    inputs: ["عدد التجهيزات", "عمق الأرض", "عدد الطوابق"],
    method: "50 ملم = (مغاسل + شاورات + مغاسل مطبخ + مصارف أرضية) × الطول؛ 110 ملم = المراحيض × الطول + النازل + الخط الرئيسي بطول عمق الأرض + إضافة؛ المناهل = الخط الرئيسي ÷ المسافة بينها + 1.",
    params: [
      p("pipe50_m", "طول 50 ملم لكل نقطة", "م", 3, 0.5, 20),
      p("pipe110_m", "طول 110 ملم لكل مرحاض", "م", 3, 0.5, 20),
      p("floor_drains_per_bath", "مصارف أرضية لكل حمام", "عدد", 1, 0, 4),
      p("main_extra_m", "إضافة للخط الرئيسي (للشارع أو البئر)", "م", 5, 0, 100),
      p("manhole_spacing_m", "المسافة بين المناهل", "م", 12, 3, 50),
    ],
    wastePct: 10,
  }),

  /* ───────── الأعمال الإضافية ───────── */
  r({
    key: "extras.facade",
    category: "extras",
    name: "تشطيب الواجهة",
    materials: ["مادة تشطيب الواجهة"],
    unit: "م²",
    inputs: ["مساحة الواجهة أو عرض الواجهة والارتفاع"],
    method: "عند عدم إدخال المساحة: عرض الواجهة الأمامية × الارتفاع الكلي للبناء والستارة − نسبة الفتحات.",
    params: [p("openings_ratio", "نسبة الفتحات من الواجهة", "—", 0.15, 0, 0.8)],
    wastePct: 10,
  }),
  r({
    key: "extras.balustrade",
    category: "extras",
    name: "محجّر الدرج",
    materials: ["محجّر"],
    unit: "م.ط",
    inputs: ["عدد قلبات الدرج"],
    method: "الطول = عدد القلبات × الطول لكل قلبة.",
    params: [p("m_per_flight", "طول المحجّر لكل قلبة", "م", 7, 1, 30)],
    wastePct: 0,
  }),
  r({
    key: "extras.gypsum_board",
    category: "extras",
    name: "الجبس بورد والأسقف الثانوية",
    materials: ["ألواح جبس بورد", "مقاطع (بروفايل)"],
    unit: "م²",
    inputs: ["المساحة أو نسبة من مساحة الطوابق"],
    method: "الألواح = المساحة × (1+الهدر) ÷ مساحة اللوح؛ المقاطع = المساحة × الطول لكل م².",
    params: [p("share_of_floor", "النسبة الافتراضية من مساحة الطوابق", "—", 0.3, 0, 1), p("sheet_m2", "مساحة اللوح", "م²", 2.88, 0.5, 6), p("profile_m_per_m2", "مقاطع لكل م²", "م/م²", 3, 0.5, 10)],
    wastePct: 10,
    source: SRC.maker,
  }),
  r({
    key: "extras.kitchen",
    category: "extras",
    name: "المطابخ والخزائن الثابتة",
    materials: ["كاونتر وخزائن"],
    unit: "م.ط",
    inputs: ["عدد المطابخ أو الطول الفعلي"],
    method: "عند عدم إدخال الطول: عدد المطابخ × الطول لكل مطبخ.",
    params: [p("m_per_kitchen", "طول الكاونتر لكل مطبخ", "م", 5, 1, 30)],
    wastePct: 0,
  }),
];

/**
 * معدلات مؤرشفة (الإصدار الأول من المحرك): تقدير الجدران الداخلية من «كثافة التقسيمات»
 * وتقدير نقاط الكهرباء والتجهيزات الصحية من المساحة أو عدد الحمامات.
 * أُوقف استخدامها في مسار «بمخططات محدودة» لأن الاستنتاج صار من فضاءات المخطط المعماري.
 * تبقى هنا للرجوع والتقارير الصادرة سابقاً (كل تقرير يحتفظ بلقطة معدلاته).
 */
export const ARCHIVED_RATE_KEYS = ["masonry.partitions", "elec.estimate", "elec.runs", "elec.wiring", "plumb.fixtures", "plumb.supply", "plumb.drain"] as const;
export const archivedRates: Rate[] = coreRates.filter((x) => (ARCHIVED_RATE_KEYS as readonly string[]).includes(x.key));

/** المكتبة الفعالة: المعدلات العامة + مكتبة البيانات الهندسية */
export const defaultRates: Rate[] = [...coreRates.filter((x) => !(ARCHIVED_RATE_KEYS as readonly string[]).includes(x.key)), ...libraryRates];

/* ───────────── دمج تعديلات الإدارة ───────────── */

/** تعديل محفوظ في قاعدة البيانات فوق القيمة الابتدائية */
export type RateOverride = {
  key: string;
  params: Record<string, number>;
  wastePct: number;
  source: string;
  approved: boolean;
  version: number;
  updatedAt: string;
};

export function mergeRates(overrides: RateOverride[], base: Rate[] = defaultRates): Rate[] {
  const map = new Map(overrides.map((o) => [o.key, o]));
  return base.map((rate) => {
    const o = map.get(rate.key);
    if (!o) return rate;
    return {
      ...rate,
      params: rate.params.map((pr) => (typeof o.params[pr.key] === "number" && Number.isFinite(o.params[pr.key]) ? { ...pr, value: o.params[pr.key] } : pr)),
      wastePct: Number.isFinite(o.wastePct) ? o.wastePct : rate.wastePct,
      source: o.source || rate.source,
      approved: o.approved,
      version: o.version,
      updatedAt: o.updatedAt,
    };
  });
}

/** واجهة القراءة التي يستخدمها المحرك — تسجّل المعدلات المستخدمة فعلاً */
export class RateBook {
  private map: Map<string, Rate>;
  readonly used = new Set<string>();
  constructor(readonly rates: Rate[]) {
    this.map = new Map(rates.map((x) => [x.key, x]));
  }
  rate(key: string): Rate {
    const rate = this.map.get(key);
    if (!rate) throw new Error(`معدل غير معرّف: ${key}`);
    this.used.add(key);
    return rate;
  }
  p(key: string, param: string): number {
    const pr = this.rate(key).params.find((x) => x.key === param);
    if (!pr) throw new Error(`معامل غير معرّف: ${key}.${param}`);
    return pr.value;
  }
  /** معامل اختياري (غير موجود في كل المعدلات) */
  opt(key: string, param: string): number | undefined {
    return this.rate(key).params.find((x) => x.key === param)?.value;
  }
  waste(key: string): number {
    return this.rate(key).wastePct;
  }
}

/** بصمة إصدار المكتبة: تتغير عند أي تعديل في أي معدل */
export function ratesFingerprint(rates: Rate[]): string {
  const s = rates.map((x) => `${x.key}@${x.version}:${x.params.map((p) => p.value).join(",")}:${x.wastePct}`).join("|");
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
