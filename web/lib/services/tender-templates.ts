import type { Option, ScalarField } from "./form-types";

/**
 * قوالب بنود التندر.
 * كل بند = حقول أساسية مشتركة + حقول خاصة بالقالب.
 * لا توجد أي قيمة هندسية افتراضية: كل القيم يدخلها المستخدم ويربطها بمرجع.
 */

const o = (pairs: [string, string][]): Option[] => pairs.map(([value, label]) => ({ value, label }));

export const workGroups = o([
  ["preliminaries", "التحضيرات"],
  ["earthworks", "الحفريات والدفن"],
  ["foundations", "الأسس"],
  ["structure", "الهيكل الإنشائي"],
  ["masonry", "أعمال الطابوق والبلوك"],
  ["insulation", "العزل"],
  ["electrical", "الكهرباء"],
  ["plumbing", "الصحيات"],
  ["mechanical", "الميكانيك"],
  ["plastering", "اللبخ"],
  ["flooring", "الأرضيات"],
  ["ceilings", "السقوف"],
  ["painting", "الأصباغ"],
  ["facades", "الواجهات"],
  ["external", "الأعمال الخارجية"],
]);

const responsibility = o([
  ["contractor", "المقاول"],
  ["owner", "صاحب العمل"],
  ["shared", "مشترك"],
]);

const units = o([
  ["m3", "م³"],
  ["m2", "م²"],
  ["lm", "م.ط"],
  ["no", "عدد"],
  ["kg", "كغم"],
  ["ton", "طن"],
  ["ls", "مقطوعية"],
]);

const base: ScalarField[] = [
  { key: "name", label: "اسم البند", type: "text", required: true },
  { key: "unit", label: "الوحدة", type: "select", options: units, required: true, placeholder: "اختر" },
  { key: "quantity", label: "الكمية", type: "number", min: 0.001, max: 100_000_000, required: true },
  { key: "description", label: "الوصف", type: "textarea", required: true, rows: 2, width: "full" },
  { key: "location", label: "الموقع", type: "text" },
  { key: "drawingRef", label: "مرجع المخطط", type: "text" },
  { key: "materialResponsibility", label: "مسؤولية توفير المواد", type: "select", options: responsibility, required: true, placeholder: "اختر" },
  { key: "laborResponsibility", label: "مسؤولية المعدات والعمالة", type: "select", options: responsibility, required: true, placeholder: "اختر" },
  { key: "specifications", label: "المواصفات", type: "textarea", rows: 2, width: "full" },
  { key: "method", label: "طريقة التنفيذ", type: "textarea", rows: 2, width: "full" },
  { key: "tests", label: "الاختبارات", type: "text" },
  { key: "acceptance", label: "معايير الاستلام", type: "text" },
  { key: "warranty", label: "الضمان", type: "text" },
  { key: "exclusions", label: "الاستثناءات", type: "text" },
];

export type TenderTemplate = { key: string; label: string; groups: string[] | "all"; fields: ScalarField[] };

export const tenderTemplates: TenderTemplate[] = [
  { key: "generic", label: "بند عام", groups: "all", fields: [] },
  {
    key: "concrete_pour",
    label: "صب الكونكريت",
    groups: ["foundations", "structure"],
    fields: [
      {
        key: "element",
        label: "العنصر الإنشائي",
        type: "select",
        required: true,
        placeholder: "اختر",
        options: o([
          ["footing", "قاعدة"],
          ["raft", "حصيرة"],
          ["tie_beam", "ميدة"],
          ["column", "عمود"],
          ["beam", "جسر"],
          ["slab", "سقف"],
          ["stair", "سلم"],
          ["wall", "جدار كونكريتي"],
          ["other", "أخرى"],
        ]),
      },
      { key: "dimensions", label: "أبعاد العنصر", type: "text" },
      { key: "thickness", label: "السماكة", type: "text" },
      { key: "concreteStrength", label: "مقاومة الكونكريت", type: "text", required: true, hint: "كما في المخططات/المواصفات" },
      { key: "concreteType", label: "نوع الكونكريت", type: "select", options: o([["ready_mix", "كونكريت معمل (جاهز)"], ["site_mix", "خلط في الموقع"]]), placeholder: "اختر" },
      { key: "rebarSpec", label: "مواصفات الشيش", type: "text" },
      { key: "barDiameters", label: "أقطار الشيش", type: "text" },
      { key: "barCount", label: "عدد القضبان", type: "text" },
      { key: "spacing", label: "التباعد والتوزيع", type: "text" },
      { key: "cover", label: "الغطاء الكونكريتي", type: "text" },
      { key: "splices", label: "تفاصيل الوصلات", type: "text" },
      { key: "openings", label: "الفتحات", type: "text" },
      { key: "formwork", label: "القالب والدعامات", type: "text" },
      { key: "pouringMethod", label: "طريقة الصب", type: "text" },
      { key: "curing", label: "الرج والرش بالماء", type: "text" },
      { key: "specReference", label: "مرجع المواصفة أو الكود", type: "text", required: true },
    ],
  },
  {
    key: "insulation",
    label: "العزل",
    groups: ["insulation", "foundations", "external"],
    fields: [
      { key: "insulationLocation", label: "موقع العزل", type: "text", required: true },
      {
        key: "insulationType",
        label: "نوع العزل",
        type: "select",
        required: true,
        placeholder: "اختر",
        options: o([
          ["bitumen_membrane", "لفائف بيتومينية"],
          ["liquid", "عزل سائل"],
          ["cementitious", "عزل أسمنتي"],
          ["thermal", "عزل حراري"],
          ["other", "أخرى"],
        ]),
      },
      { key: "product", label: "المنتج أو الشركة المعتمدة", type: "text" },
      { key: "layers", label: "عدد الطبقات", type: "text" },
      { key: "thickness", label: "السماكة", type: "text" },
      { key: "surfacePrep", label: "تجهيز السطح", type: "text" },
      { key: "primer", label: "البرايمر", type: "text" },
      { key: "details", label: "تفاصيل الفواصل والزوايا والاختراقات", type: "textarea", rows: 2, width: "full" },
      { key: "protection", label: "الحماية بعد التنفيذ", type: "text" },
      { key: "specReference", label: "مرجع المواصفة", type: "text", required: true },
    ],
  },
  {
    key: "excavation",
    label: "الحفريات والدفن",
    groups: ["earthworks"],
    fields: [
      { key: "depth", label: "عمق الحفر", type: "text" },
      { key: "soilType", label: "نوع التربة", type: "text" },
      { key: "backfillMaterial", label: "مادة الدفن", type: "text" },
      { key: "compaction", label: "متطلبات الحدل", type: "text" },
      { key: "disposal", label: "نقل المخلفات", type: "text" },
    ],
  },
  {
    key: "tiling",
    label: "التبليط والتغليف",
    groups: ["flooring", "facades", "external"],
    fields: [
      { key: "material", label: "نوع المادة", type: "text", required: true, hint: "سيراميك، بورسلين، مرمر، حلان…" },
      { key: "tileSize", label: "المقاس", type: "text" },
      { key: "bedding", label: "طبقة التأسيس واللاصق", type: "text" },
      { key: "pattern", label: "نمط التركيب", type: "text" },
      { key: "skirting", label: "الوزرة", type: "text" },
    ],
  },
  {
    key: "painting",
    label: "الأصباغ",
    groups: ["painting", "facades"],
    fields: [
      { key: "paintType", label: "نوع الصبغ", type: "text", required: true },
      { key: "brand", label: "الشركة المصنّعة", type: "text" },
      { key: "coats", label: "عدد الأوجه", type: "text" },
      { key: "surfacePrep", label: "تجهيز السطح (معجون، صنفرة…)", type: "text" },
      { key: "color", label: "اللون", type: "text" },
    ],
  },
];

export const tenderTemplateFields = { base };

export function templatesFor(group: string | undefined) {
  return tenderTemplates.filter((t) => t.groups === "all" || (group ? t.groups.includes(group) : false));
}
