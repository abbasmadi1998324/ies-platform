import type { Cond, FormDefinition, Step } from "../form-types";
import { finalConsents, keysOf, legacySectionsOf, o } from "./common";
import { designTypes, designTypeOf, facadeStyles } from "../design-types";
import { designRequestFormV1 } from "./v1/design-request-v1";

/**
 * طلب التصميم الهندسي (الإصدار 2) — خمسة أنواع، ولا تظهر إلا حقول النوع المختار:
 * - خرائط معمارية 2D / خرائط وواجهة / تصميم متكامل: بيانات الأرض والطوابق نفسها (مرة واحدة).
 * - تصميم واجهة فقط: يُطلب المخطط الموجود.
 * - إنشائي: المخطط المعماري وملاحظات النظام الإنشائي فقط — التصميم والتسليح مسؤولية فريق المنصة.
 * - داخلي: المساحات المطلوبة والصور والملاحظات.
 */

const type = (...v: string[]): Cond => ({ field: "design_type", in: v });
const facadeOnly: Cond = { all: [type("arch_facade"), { field: "facade_scope", equals: "facade_only" }] };
/** يحتاج خرائط معمارية: بيانات الأرض والطوابق وملاحظات الطوابق */
const needsPlans: Cond = { any: [type("arch_2d", "integrated"), { all: [type("arch_facade"), { field: "facade_scope", equals: "plans_facade" }] }] };
const hasFacade: Cond = { any: [type("integrated"), { all: [type("arch_facade"), { field: "facade_scope", exists: true }] }] };

const steps: Step[] = [
  {
    key: "type",
    title: "نوع التصميم",
    description: "اختر الخدمة التي تحتاجها، وستظهر لك الحقول الخاصة بها فقط.",
    sections: [
      {
        key: "type",
        fields: [
          {
            key: "design_type",
            label: "نوع التصميم",
            type: "radio",
            display: "cards",
            required: true,
            width: "full",
            options: designTypes.map((t) => ({ value: t.value, label: t.label, description: t.description, image: t.image })),
          },
          {
            key: "facade_scope",
            label: "ما المطلوب؟",
            type: "radio",
            width: "full",
            showIf: type("arch_facade"),
            required: true,
            options: o([
              ["plans_facade", "خرائط معمارية مع تصميم واجهة"],
              ["facade_only", "تصميم واجهة فقط (لدي مخطط)"],
            ]),
          },
        ],
      },
    ],
  },
  {
    key: "project",
    title: "بياناتك والمشروع",
    contact: true,
    sections: [
      {
        key: "address",
        fields: [
          { key: "governorate", label: "المحافظة", type: "governorate", required: true },
          { key: "project_address", label: "عنوان المشروع", type: "text", required: true, maxLength: 300, placeholder: "مثال: البصرة، حي الجزائر، قرب جامع…" },
        ],
      },
      {
        key: "land",
        title: "الأرض والطوابق",
        showIf: needsPlans,
        fields: [
          { key: "frontage", label: "عرض الواجهة", type: "number", unit: "م", min: 1, max: 10_000, required: true, placeholder: "مثال: 10" },
          { key: "depth", label: "عمق الأرض", type: "number", unit: "م", min: 1, max: 10_000, required: true, placeholder: "مثال: 20" },
          {
            key: "facade_direction",
            label: "اتجاه الواجهة",
            type: "select",
            required: true,
            placeholder: "اختر",
            options: o([
              ["north", "شمال"],
              ["south", "جنوب"],
              ["east", "شرق"],
              ["west", "غرب"],
              ["north_east", "شمال شرق"],
              ["north_west", "شمال غرب"],
              ["south_east", "جنوب شرق"],
              ["south_west", "جنوب غرب"],
              ["unknown", "لا أعرف"],
            ]),
          },
          {
            key: "floors_count",
            label: "عدد الطوابق المطلوب تصميمها",
            type: "radio",
            required: true,
            width: "full",
            options: o([
              ["ground", "أرضي"],
              ["two", "طابقان"],
              ["three", "ثلاثة طوابق"],
            ]),
          },
        ],
      },
    ],
  },
  {
    key: "needs",
    title: "متطلباتك",
    sections: [
      /* ───── الخرائط المعمارية (2D / مع واجهة / متكامل) ───── */
      {
        key: "plans",
        showIf: needsPlans,
        fields: [
          {
            key: "requirements",
            label: "متطلباتك الأساسية",
            type: "textarea",
            rows: 4,
            width: "full",
            required: true,
            minLength: 10,
            maxLength: 4000,
            showIf: { not: type("integrated") },
            placeholder: "اكتب احتياجاتك بكلماتك: عدد غرف النوم، المطبخ، الصالة، الضيوف، الكراج…",
          },
          {
            key: "integrated_notes",
            label: "متطلباتك وملاحظاتك",
            type: "textarea",
            rows: 5,
            width: "full",
            required: true,
            minLength: 10,
            maxLength: 4000,
            showIf: type("integrated"),
            hint: "التصميم المتكامل يشمل: خرائط 2D، تصميم الواجهة، مخططات الكهرباء والصحيات والكاميرات والتبريد والتكييف.",
            placeholder: "مثال: 4 غرف نوم، مطبخ مغلق، مكان الغسالة في السطح، كاميرات على المدخل والكراج، سبلت في كل غرفة…",
          },
          {
            key: "key_note",
            label: "أهم ملاحظة يجب توفرها في المخطط",
            type: "textarea",
            rows: 2,
            width: "full",
            maxLength: 1000,
            placeholder: "مثال: غرفة نوم في الطابق الأرضي لكبار السن",
          },
          { key: "notes_ground", label: "ملاحظات الطابق الأرضي", type: "textarea", rows: 2, width: "full", maxLength: 2000 },
          {
            key: "notes_first",
            label: "ملاحظات الطابق الأول",
            type: "textarea",
            rows: 2,
            width: "full",
            maxLength: 2000,
            showIf: { field: "floors_count", in: ["two", "three"] },
          },
          {
            key: "notes_second",
            label: "ملاحظات الطابق الثاني",
            type: "textarea",
            rows: 2,
            width: "full",
            maxLength: 2000,
            showIf: { field: "floors_count", equals: "three" },
          },
          {
            key: "f_files",
            label: "إرفاق ملف",
            type: "attachment",
            accept: ["drawing", "image", "doc"],
            maxFiles: 10,
            hint: "اختياري: سند أو مخطط الأرض، رسم يدوي، أو أي ملف يوضح طلبك.",
          },
        ],
      },

      /* ───── تصميم واجهة فقط ───── */
      {
        key: "existing",
        showIf: facadeOnly,
        fields: [
          {
            key: "f_existing_plan",
            label: "المخطط الموجود لديك",
            type: "attachment",
            accept: ["drawing", "image"],
            maxFiles: 10,
            required: true,
            hint: "مطلوب لتصميم الواجهة: المخطط المعماري بصيغة PDF أو DWG، أو صور واضحة له.",
          },
        ],
      },

      /* ───── الواجهة (خرائط وواجهة / واجهة فقط / متكامل) ───── */
      {
        key: "facade",
        title: "الواجهة",
        showIf: hasFacade,
        fields: [
          {
            key: "facade_style",
            label: "نمط الواجهة",
            type: "radio",
            display: "cards",
            required: true,
            width: "full",
            options: facadeStyles.map((s) => ({ value: s.value, label: s.label, description: s.description, image: s.image })),
          },
          {
            key: "facade_style_other",
            label: "صف النمط الذي تريده",
            type: "text",
            width: "full",
            maxLength: 300,
            required: true,
            showIf: { field: "facade_style", equals: "other" },
            placeholder: "مثال: تراثي بغدادي بالشناشيل",
          },
          {
            key: "facade_finishes",
            label: "تفضيلات تشطيب الواجهة",
            type: "multiselect",
            width: "full",
            options: o([
              ["paint", "صبغ"],
              ["porcelain", "بورسلين"],
              ["marble", "مرمر"],
              ["stone", "حجر"],
            ]),
          },
          { key: "facade_finishes_other", label: "تفضيلات أخرى للتشطيب", type: "text", width: "full", maxLength: 300, placeholder: "مثال: كلادينج، طابوق جفقيم، ألوان فاتحة" },
          {
            key: "f_references",
            label: "صور مرجعية لواجهات تعجبك",
            type: "attachment",
            accept: ["image", "doc", "drawing"],
            maxFiles: 15,
            hint: "اختياري — يمكنك إرفاق أكثر من صورة.",
          },
        ],
      },

      /* ───── التصميم الإنشائي ───── */
      {
        key: "structural",
        showIf: type("structural"),
        fields: [
          {
            key: "f_arch_plans",
            label: "المخططات المعمارية أو الملفات المتوفرة",
            type: "attachment",
            accept: ["drawing", "image", "doc"],
            maxFiles: 15,
            required: true,
            hint: "مطلوبة للتصميم الإنشائي: PDF أو DWG أو صور واضحة. يمكنك إرفاق أكثر من ملف.",
          },
          {
            key: "structural_notes",
            label: "النظام الإنشائي أو ملاحظاتك الخاصة",
            type: "textarea",
            rows: 4,
            width: "full",
            maxLength: 4000,
            hint: "لا حاجة لتفاصيل التسليح أو الحسابات — هذه مسؤولية فريق التصميم في المنصة.",
            placeholder: "مثال: أفضّل هيكل كونكريتي، وأريد إمكانية إضافة طابق مستقبلاً",
          },
        ],
      },

      /* ───── التصميم الداخلي ───── */
      {
        key: "interior",
        showIf: type("interior"),
        fields: [
          {
            key: "interior_spaces",
            label: "المساحات المطلوب تصميمها",
            type: "multiselect",
            required: true,
            width: "full",
            options: o([
              ["living", "الصالة"],
              ["guests", "الضيوف / المجلس"],
              ["master_bedroom", "غرفة النوم الرئيسية"],
              ["bedrooms", "غرف النوم"],
              ["kitchen", "المطبخ"],
              ["bathrooms", "الحمامات"],
              ["entrance", "المدخل والممرات"],
              ["other", "أخرى"],
            ]),
          },
          {
            key: "interior_spaces_other",
            label: "حدد المساحات الأخرى",
            type: "text",
            width: "full",
            maxLength: 300,
            required: true,
            showIf: { field: "interior_spaces", includes: "other" },
          },
          {
            key: "f_interior_plans",
            label: "المخططات المعمارية",
            type: "attachment",
            accept: ["drawing", "image", "doc"],
            maxFiles: 10,
            hint: "يفضّل PDF، أو أي ملفات متوفرة لديك.",
          },
          { key: "f_current_photos", label: "صور المساحات الحالية", type: "attachment", accept: ["image"], maxFiles: 20, hint: "إن وجدت." },
          { key: "f_inspiration", label: "صور مرجعية لتصاميم تعجبك", type: "attachment", accept: ["image", "doc"], maxFiles: 20 },
          { key: "general_notes", label: "ملاحظاتك العامة", type: "textarea", rows: 4, width: "full", maxLength: 4000, placeholder: "الألوان المفضلة، الأسلوب، الميزانية التقريبية، أي تفاصيل تهمك…" },
        ],
      },
    ],
  },
];

export const designRequestForm: FormDefinition = {
  version: 2,
  singlePage: true,
  title: (d) => {
    const t = designTypeOf(d.design_type)?.label;
    const label = d.design_type === "arch_facade" && d.facade_scope === "facade_only" ? "تصميم واجهة فقط" : t;
    const where = typeof d.project_address === "string" && d.project_address.trim() ? d.project_address.trim().slice(0, 60) : undefined;
    return label ? (where ? `${label} — ${where}` : label) : undefined;
  },
  steps: [
    ...steps,
    {
      key: "legacy",
      legacy: true,
      title: "بيانات النموذج السابق",
      description: "للاطلاع فقط (يظهر لفريق المنصة): بيانات أُدخلت بالنموذج السابق قبل التحديث.",
      showIf: { field: "design_types", exists: true },
      sections: legacySectionsOf(designRequestFormV1, keysOf(steps)),
    },
    { key: "review", title: "الإرسال", sections: [finalConsents()] },
  ],
};
