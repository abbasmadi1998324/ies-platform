/**
 * حصر الكميات — الأنواع المشتركة لمحرك الحساب.
 * هذا المجلد (lib/takeoff) منطق حساب صافٍ: لا يعتمد على الواجهة ولا على قاعدة البيانات،
 * ويعمل بالطريقة نفسها في المتصفح (إعادة الحساب الفوري) وفي الخادم (إصدار التقرير).
 */

/** مصدر النتيجة — مرتبة من الأدق إلى الأضعف */
export type Basis = "measured" | "derived" | "estimated" | "unavailable";

export const basisOrder: Basis[] = ["measured", "derived", "estimated", "unavailable"];

export const basisLabels: Record<Basis, string> = {
  measured: "محسوبة من أبعاد فعلية",
  derived: "مشتقة من بيانات أخرى",
  estimated: "تقديرية بمعدل هندسي",
  unavailable: "غير قابلة للحساب لنقص المعلومات",
};

export const basisShort: Record<Basis, string> = {
  measured: "أبعاد فعلية",
  derived: "مشتقة",
  estimated: "تقديرية",
  unavailable: "غير محسوبة",
};

/** الأضعف بين عدة مصادر: نتيجة تعتمد على قيمة تقديرية تصبح تقديرية */
export function weakest(...bases: Basis[]): Basis {
  return bases.reduce<Basis>((w, b) => (basisOrder.indexOf(b) > basisOrder.indexOf(w) ? b : w), "measured");
}

/** كمية مع مصدرها */
export type Q = { v: number; b: Basis };
export const q = (v: number, b: Basis): Q => ({ v, b });

/** وحدات القياس الموحدة */
export const units = {
  m3: "م³",
  m2: "م²",
  m: "م.ط",
  cm: "سم",
  kg: "كغم",
  ton: "طن",
  bag: "كيس",
  piece: "قطعة",
  count: "عدد",
  point: "نقطة",
  liter: "لتر",
  roll: "رول",
  sheet: "لوح",
  lump: "مقطوعية",
  kw: "ك.واط",
  amp: "أمبير",
  mm2: "ملم²",
} as const;
export type Unit = (typeof units)[keyof typeof units];

/** مجموعات الحصر التقديري */
export type GroupKey = "structure" | "masonry" | "plaster" | "tiling" | "paint" | "insulation" | "openings" | "electrical" | "plumbing" | "extras";

export const groupTitles: Record<GroupKey, string> = {
  structure: "الأساسات والهيكل",
  masonry: "البناء والطابوق",
  plaster: "اللبخ",
  tiling: "الأرضيات والسيراميك",
  paint: "الصبغ والمعجون",
  insulation: "العزل",
  openings: "الأبواب والشبابيك",
  electrical: "الكهرباء",
  plumbing: "الصحيات والمجاري",
  extras: "الواجهة والدرج والأعمال الإضافية",
};

export const groupKeys = Object.keys(groupTitles) as GroupKey[];

/** مادة مرتبطة بفقرة عمل */
export type MaterialLine = {
  /** مفتاح ثابت للمادة — يُستخدم لتجميع الملخص ولربط الأسعار مستقبلاً (خدمة التسعير منفصلة) */
  key: string;
  name: string;
  unit: Unit;
  /** الكمية الصافية قبل الهدر */
  net: number;
  wastePct: number;
  /** الكمية مع الهدر */
  qty: number;
  basis: Basis;
};

/** فقرة عمل */
export type WorkItem = {
  id: string;
  group: GroupKey;
  title: string;
  unit: Unit;
  /** null = غير قابلة للحساب */
  qty: number | null;
  basis: Basis;
  /** طريقة الحساب بكلمات واضحة */
  method: string;
  assumptions: string[];
  /** مفاتيح المعدلات المستخدمة من المكتبة */
  rates: string[];
  materials: MaterialLine[];
  /** المعلومة الناقصة عند تعذر الحساب */
  missing?: string;
};

export type GroupResult = { key: GroupKey; title: string; items: WorkItem[] };

/** قيم مشتقة مشتركة تُعرض للمستخدم ليرى كيف تُبنى الحسابات */
export type DerivedValue = { key: string; label: string; unit: Unit; value: number; basis: Basis; note?: string };

export type MaterialSummary = { key: string; name: string; unit: Unit; qty: number; basis: Basis; groups: GroupKey[] };

/** ما استنتجته المنصة لكل فضاء (كهرباء وصحيات) — يُعرض للمراجعة ولا يُعد تفاصيل تنفيذية */
export type SpaceBreakdown = {
  id: string;
  floor: string;
  type: string;
  name: string;
  count: number;
  area: number;
  lighting: number;
  fixture: string;
  switches: number;
  sockets: number;
  power: number;
  fixed: number;
  tv: number;
  data: number;
  cameras: number;
  ac: number;
  wc: number;
  basin: number;
  shower: number;
  sink: number;
  washer: number;
  floorDrain: number;
  hose: number;
  /** الأجهزة المفترضة في الفضاء */
  appliances: string[];
};

export type TakeoffResult = {
  engineVersion: string;
  computedAt: string;
  derived: DerivedValue[];
  groups: GroupResult[];
  materials: MaterialSummary[];
  missing: string[];
  assumptions: string[];
  notes: string[];
  /** المعدلات المستخدمة فعلاً (لقطة لحظة الحساب) */
  ratesUsed: string[];
  counts: Record<Basis, number>;
  /** الإصدار 2: الاستنتاج لكل فضاء (مسار المخططات المحدودة) */
  spaces?: SpaceBreakdown[];
};
