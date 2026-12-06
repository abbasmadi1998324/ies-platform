import type { FormDefinition } from "../form-types";
import { finalConsents, locationFields, o, projectTypes } from "./common";

/** حقل «نوع العقد» في النموذج السابق — يظهر فقط في الطلبات القديمة التي تحمل قيمة له.
 * الطلبات الجديدة تختار النوع ضمن «مواصفات العمل» (نظام فقرات العقد، الأنواع الخمسة). */
const oldContractTypes = o([
  ["structure", "عقد هيكل"],
  ["finishes", "عقد تشطيبات"],
  ["turnkey", "عقد تسليم مفتاح"],
]);

/** أنواع أُلغيت قبل ذلك — لعرض الطلبات القديمة فقط */
const legacyContractTypes = o([
  ["materials_labor", "العمل مع تجهيز المواد"],
  ["labor_only", "العمل فقط (المواد على صاحب العمل)"],
  ["specific_works", "أعمال محددة"],
  ["subcontract", "مقاولة ثانوية"],
  ["supply", "تجهيز مواد"],
  ["electrical", "كهرباء"],
  ["plumbing", "صحيات"],
  ["insulation", "عزل"],
  ["external", "أعمال خارجية"],
]);

export const tendersForm: FormDefinition = {
  version: 2,
  singlePage: true,
  title: (d) => (typeof d.tender_title === "string" ? d.tender_title : undefined),
  steps: [
    {
      key: "info",
      title: "معلومات التندر",
      description: "يتولى فريق المنصة تنظيم وثائق التندر ومراجعتها قبل طرحها على المقاولين.",
      sections: [
        {
          key: "info",
          fields: [
            { key: "tender_title", label: "عنوان التندر", type: "text", required: true, placeholder: "مثال: تنفيذ هيكل دار سكنية بطابقين" },
            { key: "project_type", label: "نوع المشروع", type: "select", options: projectTypes, required: true, placeholder: "اختر" },
            { key: "contract_type", label: "نوع العقد (النموذج السابق)", type: "select", options: oldContractTypes, legacyOptions: legacyContractTypes, showIf: { field: "contract_type", exists: true }, placeholder: "اختر" },
            ...locationFields,
            { key: "scope_summary", label: "وصف مختصر للعمل", type: "textarea", rows: 3, width: "full", required: true, minLength: 10, placeholder: "مثال: بناء هيكل دار سكنية بطابقين على قطعة 200 م²" },
            { key: "exclusions", label: "الاستثناءات (أعمال غير مشمولة)", type: "textarea", rows: 2, width: "full" },
          ],
        },
      ],
    },
    {
      key: "spec",
      title: "مواصفات العمل",
      description: "نفس نظام فقرات عقد المقاولة: اختر نوع العقد، أجب عن أسئلة «هل توجد…؟»، ثم أجب عن سؤال كل فقرة عمل. يسعّر المقاولون على هذه المواصفات، وتُنقل إلى العقد بعد اختيار العرض.",
      sections: [{ key: "spec", fields: [{ key: "spec", label: "مواصفات العمل", type: "contract-spec", required: true, width: "full" }] }],
    },
    {
      key: "schedule",
      title: "الجدول الزمني",
      sections: [
        {
          key: "schedule",
          fields: [
            { key: "expected_start", label: "موعد البدء المتوقع", type: "date", future: true },
            { key: "duration_days", label: "مدة التنفيذ المتوقعة", type: "number", integer: true, min: 1, max: 3650, unit: "يوم" },
            { key: "bids_deadline", label: "آخر موعد لاستلام العروض", type: "date", future: true, required: true },
            { key: "site_visit", label: "زيارة موقع للمقاولين", type: "boolean" },
            {
              key: "site_visit_notes",
              label: "تفاصيل زيارة الموقع",
              type: "text",
              showIf: { field: "site_visit", equals: true },
              required: true,
            },
            {
              key: "payment_preference",
              label: "طريقة الدفعات المفضلة",
              type: "select",
              placeholder: "اختر",
              options: o([
                ["milestones", "حسب مراحل الإنجاز"],
                ["monthly", "شهرية حسب الكشوفات"],
                ["advance_milestones", "دفعة مقدمة ثم مراحل"],
                ["to_discuss", "تُحدد لاحقاً"],
              ]),
            },
          ],
        },
      ],
    },
    {
      key: "items",
      title: "جدول الكميات",
      description: "الكميات التي يسعّر عليها المقاولون. المواصفات نفسها تُحدد في «مواصفات العمل» أعلاه. لا تُدخل قيماً هندسية لا تستند إلى مخطط.",
      sections: [
        {
          key: "items",
          fields: [
            {
              key: "items_source",
              label: "طريقة إدخال البنود",
              type: "radio",
              required: true,
              width: "full",
              options: o([
                ["manual", "سأدخل البنود الآن"],
                ["boq_file", "لدي جدول كميات جاهز سأرفقه"],
                ["platform", "أريد من فريق المنصة إعداد البنود من المخططات"],
              ]),
            },
            {
              key: "items",
              label: "بنود الأعمال",
              type: "tender-items",
              showIf: { field: "items_source", equals: "manual" },
              required: true,
              maxItems: 300,
              width: "full",
            },
          ],
        },
      ],
    },
    {
      key: "files",
      title: "المستندات",
      sections: [
        {
          key: "files",
          fields: [
            { key: "f_drawings", label: "المخططات", type: "attachment", accept: ["drawing"], required: true },
            { key: "f_specs", label: "المواصفات الفنية", type: "attachment", accept: ["doc"] },
            {
              key: "f_boq",
              label: "جدول الكميات",
              type: "attachment",
              accept: ["sheet", "doc"],
              requiredIf: { field: "items_source", equals: "boq_file" },
            },
            { key: "f_other", label: "مستندات أخرى", type: "attachment", accept: ["doc", "image"] },
          ],
        },
      ],
    },
    {
      key: "terms",
      title: "شروط إضافية",
      description: "مسؤولية المواد والتنفيذ والفحص والاستلام تُحدد لكل مجموعة وفقرة في «مواصفات العمل». اكتب هنا ما يهمك غير ذلك.",
      sections: [
        {
          key: "terms",
          fields: [
            { key: "t_responsibilities", label: "مسؤوليات الأطراف (النموذج السابق)", type: "textarea", rows: 2, width: "full", showIf: { field: "t_responsibilities", exists: true } },
            { key: "t_materials", label: "المواد والنقل والتخزين (النموذج السابق)", type: "textarea", rows: 2, width: "full", showIf: { field: "t_materials", exists: true } },
            { key: "t_delay", label: "التأخير والغرامات", type: "textarea", rows: 2, width: "full" },
            { key: "t_variations", label: "التعديلات والأعمال الإضافية", type: "textarea", rows: 2, width: "full" },
            { key: "t_acceptance", label: "الاختبارات والاستلام (النموذج السابق)", type: "textarea", rows: 2, width: "full", showIf: { field: "t_acceptance", exists: true } },
            { key: "t_warranty", label: "العيوب والضمان", type: "textarea", rows: 2, width: "full" },
            { key: "t_other", label: "شروط أخرى", type: "textarea", rows: 2, width: "full" },
          ],
        },
      ],
    },
    { key: "review", title: "المراجعة والإرسال", sections: [finalConsents()] },
  ],
};
