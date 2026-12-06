import type { ContractType } from "./types";
import { term } from "../terms";

/**
 * فهرس الأعمال لكل نوع عقد.
 * - كل عمل يُسأل عنه "هل يوجد؟": نعم = تظهر بنوده ويدخل العقد، لا = يُستبعد كلياً.
 * - العمل الذي له أعمال فرعية (مثل السقوف) لا بنود له بذاته؛ البنود تكون للفرعيات المختارة.
 * - النصوص في hints أمثلة توضيحية تظهر داخل الحقل فقط ولا تدخل العقد. لا قيم فنية افتراضية.
 */

export type PointKey = "description" | "quantity" | "materials" | "specs" | "method" | "inspection" | "supplier" | "notes";

export type PointDef = {
  key: PointKey | string;
  label: string;
  /** السؤال الموجّه للطرفين */
  question: string;
  kind: "text" | "quantity" | "supplier";
  /** لا يقبل "لا ينطبق" */
  noNa?: boolean;
  /** اختياري: لا يمنع إصدار العقد إذا بقي فارغاً */
  optional?: boolean;
  hint?: string;
};

export const basePoints: PointDef[] = [
  { key: "description", label: "وصف العمل", question: "شنو العمل اللي راح يتنفذ بالضبط؟", kind: "text", noNa: true },
  { key: "quantity", label: "الكمية", question: "شكد الكمية ووحدة القياس؟", kind: "quantity", hint: "الكمية التقريبية أو: حسب الذرعة الفعلية" },
  { key: "materials", label: "المواد ومنشؤها", question: "شنو المواد المستخدمة ومنشأها أو الشركة المصنّعة؟", kind: "text" },
  { key: "specs", label: "المواصفات والأبعاد", question: "شنو المواصفات والأبعاد؟", kind: "text", hint: "أو: حسب المخطط المرقم (…) المرفق" },
  { key: "method", label: "طريقة التنفيذ", question: "شلون راح يتنفذ العمل؟", kind: "text" },
  { key: "inspection", label: "الفحص والاستلام", question: "منو يفحص العمل ومتى، وشلون يُستلم؟", kind: "text" },
  { key: "supplier", label: "تجهيز المواد", question: "منو يجهّز المواد؟", kind: "supplier", noNa: true },
  { key: "notes", label: "ملاحظات", question: "أي اتفاق آخر يخص هذا العمل", kind: "text", optional: true },
];

export type WorkDef = {
  key: string;
  /** يقتصر العمل على هذه الأنواع؛ إن لم يُحدد فيتبع المجموعة */
  types?: ContractType[];
  hints?: Partial<Record<PointKey, string>>;
  /** بنود إضافية خاصة بهذا العمل */
  extra?: { key: string; label: string; question: string; hint?: string }[];
  children?: WorkDef[];
};

export type GroupDef = { key: string; label: string; types: ContractType[]; works: WorkDef[] };

const S: ContractType[] = ["structure", "turnkey"];
const F: ContractType[] = ["finishes", "turnkey"];
const ALL: ContractType[] = ["structure", "finishes", "turnkey"];

const concreteHints = {
  materials: "نوع السمنت ومنشؤه، الشيش ومنشؤه، مصدر الرمل والحصو",
  specs: "الأبعاد والتسليح حسب المخطط الإنشائي المرقم (…)",
  method: "الخلط (معمل/موقع)، الرج، فترة الرش بالماء، مدة فك القالب",
  inspection: "فحص الشيش والقالب قبل الصب من قبل المهندس المشرف، فحص المكعبات",
};

export const catalog: GroupDef[] = [
  {
    key: "prep",
    label: "التحضيرات وأعمال الموقع",
    types: S,
    works: [
      { key: "site_clearing", hints: { description: "إزالة المخلفات والبناء القديم إن وجد ونقلها خارج الموقع" } },
      { key: "setting_out", hints: { method: "التأشير حسب المخطط وحدود القطعة، بحضور الطرف الأول" } },
      { key: "soil_test", hints: { description: "فحص التربة من مختبر معتمد وتحديد قابلية التحمل" } },
      { key: "excavation", hints: { specs: "العمق والأبعاد حسب المخطط", method: "يدوي أو آلي (شفل)" } },
      { key: "backfill", hints: { materials: "نوع مادة الدفن (سبيس، تراب نظيف…)", method: "الحدل بطبقات وسمك كل طبقة" } },
    ],
  },
  {
    key: "foundations",
    label: "الأسس",
    types: S,
    works: [
      { key: "blinding", hints: { specs: "السمك ونسبة الخلط", materials: concreteHints.materials } },
      {
        key: "footings",
        hints: concreteHints,
        extra: [{ key: "footing_type", label: "نوع الأساس", question: "شنو نوع الأسس؟", hint: "منفردة، شريطية، حصيرة (لبشة)…" }],
      },
      { key: "tie_beams", hints: concreteHints },
      { key: "foundation_insulation", hints: { materials: "نوع القير أو اللفائف ومنشؤها", method: "عدد الطبقات والأوجه المعزولة" } },
      { key: "anti_termite", hints: { materials: "اسم المادة ومنشؤها", method: "مرحلة الرش وكميته" } },
    ],
  },
  {
    key: "frame",
    label: "الهيكل الكونكريتي",
    types: S,
    works: [
      { key: "columns", hints: concreteHints },
      { key: "beams", hints: concreteHints },
      {
        key: "slabs",
        children: [
          { key: "slab_solid", hints: concreteHints },
          { key: "slab_hordi", hints: { ...concreteHints, materials: "نوع بلوك الهوردي ومنشؤه، السمنت، الشيش" } },
          { key: "slab_shilman", hints: { materials: "مقاس الشيلمان ومنشؤه، نوع الطابوق" } },
        ],
      },
      { key: "slab_conduits", hints: { materials: "نوع الأنابيب ومنشؤها", inspection: "مطابقة مواقع التأسيس للمخطط قبل الصب" } },
      { key: "stairs", hints: concreteHints },
      { key: "ground_slab", hints: { specs: "السمك والتسليح إن وجد", method: "الحدل تحت الدكة، النايلون" } },
    ],
  },
  {
    key: "masonry",
    label: "أعمال البناء (الطابوق والبلوك)",
    types: S,
    works: [
      { key: "brick", hints: { materials: "نوع الطابوق ومعمله، نوع السمنت", specs: "سمك الجدران (24 أو 12 سم…) حسب المخطط" } },
      { key: "block", hints: { materials: "نوع البلوك أو الثرمستون ومنشؤه", specs: "سمك الجدران حسب المخطط" } },
      { key: "lintels", hints: { specs: "الأبعاد والتسليح" } },
      { key: "parapet", hints: { specs: "الارتفاع والسمك" } },
      { key: "boundary_wall", hints: { specs: "الطول والارتفاع ونوع الأساس" } },
    ],
  },
  {
    key: "roof",
    label: "السطح",
    types: ALL,
    works: [
      { key: "roof_insulation", hints: { materials: "نوع العازل (رول، قير، فوم…) ومنشؤه", inspection: "فحص الغمر بالماء لمدة متفق عليها قبل التغطية" } },
      { key: "roof_slope", types: F, hints: { specs: "اتجاه الميول وعدد المرازيب ومواقعها" } },
      { key: "roof_finish", types: F, hints: { materials: "نوع التبليط (شتايكر، كاشي…) ومنشؤه" } },
    ],
  },
  {
    key: "plaster",
    label: "اللبخ",
    types: F,
    works: [
      { key: "plaster_internal", hints: { materials: "جص أو سمنت، ومنشؤه", method: "عدد الطبقات، استعمال الزوايا المعدنية" } },
      { key: "plaster_external", hints: { materials: "نوع السمنت ومنشؤه", method: "الشبك عند التقاء الكونكريت بالطابوق" } },
    ],
  },
  {
    key: "floors",
    label: "الأرضيات",
    types: F,
    works: [
      { key: "floor_screed", hints: { specs: "السمك ونسبة الخلط" } },
      { key: "floor_kashi", hints: { materials: "نوع الكاشي ومعمله، القياس", specs: "القياس واللون" } },
      { key: "floor_ceramic", hints: { materials: "المنشأ والدرجة (فرز أول…)", specs: "القياس والسمك واللون" } },
      { key: "floor_marble", hints: { materials: "نوع المرمر ومنشؤه", specs: "السمك والقياس، الجلي والتلميع" } },
      { key: "skirting", hints: { specs: "الارتفاع والمادة" } },
    ],
  },
  {
    key: "walls",
    label: "الجدران والسقوف",
    types: F,
    works: [
      { key: "wall_ceramic", hints: { specs: "ارتفاع التغليف والقياس" } },
      {
        key: "paint",
        hints: { materials: "نوع الصبغ (بلاستك، زيتي…) والشركة المصنّعة", method: "المعجون والصنفرة قبل الصبغ" },
        extra: [{ key: "coats", label: "عدد الأوجه", question: "كم وجه صبغ؟" }],
      },
      { key: "false_ceiling", hints: { materials: "نوع الجبس بورد والهيكل ومنشؤهما", specs: "الارتفاع والتصميم حسب المخطط" } },
      { key: "cornices", hints: { specs: "التصميم والمواقع" } },
    ],
  },
  {
    key: "openings",
    label: "الأبواب والشبابيك",
    types: F,
    works: [
      { key: "doors_internal", hints: { materials: "نوع الخشب أو المادة ومنشؤها، الإكسسوارات" } },
      { key: "doors_external", hints: { materials: "نوع الحديد وسمك الصاج، الأقفال" } },
      {
        key: "windows",
        hints: { materials: "ألمنيوم أو يو بي في سي ومنشؤه" },
        extra: [{ key: "glass", label: "الزجاج", question: "شنو نوع الزجاج وسمكه؟", hint: "مفرد، مزدوج (دبل)…" }],
      },
      { key: "grills", hints: { specs: "مقاس الحديد والتصميم" } },
      { key: "railing", hints: { materials: "حديد، ستيل، خشب…" } },
    ],
  },
  {
    key: "electrical",
    label: "الكهرباء",
    types: F,
    works: [
      { key: "elec_conduits", hints: { materials: "نوع الأنابيب والعلب ومنشؤها" } },
      { key: "elec_wiring", hints: { materials: "منشأ الوايرات", specs: "مقاطع الوايرات لكل دائرة (إنارة، بريزات، سبلت…)" } },
      { key: "elec_accessories", hints: { materials: "الشركة المصنّعة واللون" } },
      { key: "elec_board", hints: { materials: "نوع البورد والقواطع ومنشؤها", specs: "عدد الخطوط" } },
      { key: "elec_earthing", hints: { method: "عدد الأقطاب وعمقها", inspection: "قياس مقاومة الإرثنك" } },
      { key: "elec_lighting", hints: { description: "الثريات واللمبات المشمولة ومن يختارها" } },
      { key: "elec_changeover", hints: { specs: "عدد الأمبيرات" } },
    ],
  },
  {
    key: "plumbing",
    label: "الصحيات (الماء والمجاري)",
    types: F,
    works: [
      { key: "water_supply", hints: { materials: "نوع الأنابيب (بي بي آر…) ومنشؤها", inspection: "فحص الضغط قبل الغلق" } },
      { key: "drainage", hints: { materials: "نوع الأنابيب ومنشؤها", inspection: "فحص الجريان والتسرب" } },
      { key: "sanitary", hints: { materials: "المنشأ أو الشركة لكل قطعة", description: "عدد المغاسل والمرافق والخلاطات" } },
      { key: "septic", hints: { specs: "الأبعاد والسعة", method: "بناء بالطابوق أو كونكريت، اللبخ والعزل" } },
      { key: "water_tanks", hints: { materials: "سعة الخزانات ومنشؤها، نوع الماطور" } },
      { key: "heaters", hints: { materials: "العدد والسعة والمنشأ" } },
    ],
  },
  {
    key: "others",
    label: "أعمال أخرى",
    types: F,
    works: [
      { key: "ac_prep", hints: { specs: "عدد النقاط ومواقعها" } },
      { key: "facade", hints: { materials: "نوع التغليف (حلان، كلادينك، شتايكر…) ومنشؤه", specs: "حسب المخطط أو التصميم المرفق" } },
      { key: "kitchen", hints: { materials: "نوع الخشب أو المادة، سطح الكاونتر" } },
      { key: "yard_paving", hints: { materials: "نوع المقرنص أو الكاشي ومنشؤه" } },
    ],
  },
];

/** المجموعات الظاهرة لنوع العقد */
export function groupsFor(type: ContractType | undefined): GroupDef[] {
  if (!type) return [];
  return catalog
    .filter((g) => g.types.includes(type))
    .map((g) => ({ ...g, works: g.works.filter((w) => (w.types ?? g.types).includes(type)) }))
    .filter((g) => g.works.length > 0);
}

export const workLabel = (key: string, gov?: string | null) => term(key, gov).label;

/** بنود العمل: الأساسية + الإضافية الخاصة به، مع أمثلة التوضيح */
export function pointsFor(work?: WorkDef): PointDef[] {
  const base = basePoints.map((p) => ({ ...p, hint: work?.hints?.[p.key as PointKey] ?? p.hint }));
  const extra: PointDef[] = (work?.extra ?? []).map((e) => ({ ...e, kind: "text" as const }));
  // البنود الإضافية تأتي بعد المواصفات
  const at = base.findIndex((p) => p.key === "method");
  return [...base.slice(0, at), ...extra, ...base.slice(at)];
}

