import type { FormDefinition } from "../../form-types";
import { codeReferences, finalConsents, locationFields, notesField, o, projectTypes, structuralSystems } from "../common";

const dt = (v: string) => ({ field: "drawing_types", includes: v });

/** نموذج مراجعة التصاميم السابق (الإصدار 1) — مؤرشف؛ تُعرض حقوله في الطلبات القديمة فقط */
export const designReviewFormV1: FormDefinition = {
  version: 1,
  title: (d) => (typeof d.project_name === "string" ? d.project_name : undefined),
  steps: [
    {
      key: "scope",
      title: "نطاق المراجعة",
      sections: [
        {
          key: "scope",
          fields: [
            {
              key: "drawing_types",
              label: "المخططات المطلوب مراجعتها",
              type: "multiselect",
              required: true,
              width: "full",
              selectAllValue: "__all",
              options: o([
                ["architectural", "معماري"],
                ["structural", "إنشائي"],
                ["electrical", "كهربائي"],
                ["plumbing_mech", "صحي وميكانيكي"],
                ["facades", "واجهات"],
                ["interior", "داخلي"],
              ]),
            },
            {
              key: "review_types",
              label: "نوع المراجعة",
              type: "multiselect",
              required: true,
              width: "full",
              options: o([
                ["comprehensive", "مراجعة شاملة"],
                ["structural", "مراجعة إنشائية"],
                ["architectural", "مراجعة معمارية"],
                ["dimensions", "الأبعاد والمساحات"],
                ["clashes", "التعارضات بين التخصصات"],
                ["details", "تفاصيل التنفيذ"],
                ["spec_compliance", "المطابقة للمواصفات"],
                ["quantities", "مراجعة الكميات"],
                ["previous_revisions", "مراجعة تعديلات سابقة"],
              ]),
            },
            {
              key: "deliverable_level",
              label: "مستوى المخرج",
              type: "radio",
              required: true,
              width: "full",
              options: o([
                ["markup", "ملاحظات على المخطط فقط"],
                ["detailed_report", "تقرير تفصيلي مع مقترحات معالجة"],
              ]),
            },
          ],
        },
      ],
    },
    {
      key: "project",
      title: "معلومات المشروع",
      sections: [
        {
          key: "basics",
          fields: [
            { key: "project_name", label: "اسم المشروع", type: "text", required: true },
            { key: "building_type", label: "نوع المبنى", type: "select", options: projectTypes, required: true, placeholder: "اختر" },
            ...locationFields,
            { key: "land_area", label: "مساحة الأرض", type: "number", unit: "م²", min: 1, max: 10_000_000 },
            { key: "built_area", label: "مساحة البناء", type: "number", unit: "م²", min: 1, max: 10_000_000, required: true },
            { key: "floors", label: "عدد الطوابق", type: "number", integer: true, min: 1, max: 200, required: true },
            {
              key: "design_stage",
              label: "مرحلة التصميم",
              type: "select",
              required: true,
              placeholder: "اختر",
              options: o([
                ["concept", "تصميم مبدئي"],
                ["detailed", "تصميم تفصيلي"],
                ["for_construction", "جاهز للتنفيذ"],
                ["under_construction", "قيد التنفيذ"],
              ]),
            },
            { key: "structural_system", label: "النظام الإنشائي", type: "select", options: structuralSystems, placeholder: "اختر" },
            { key: "code_reference", label: "الكود أو الاشتراطات المرجعية", type: "select", options: codeReferences, required: true, placeholder: "اختر" },
            { key: "code_other", label: "حدد الكود", type: "text", showIf: { field: "code_reference", equals: "other" }, required: true },
            { key: "designer", label: "الجهة التي أعدّت التصميم", type: "text" },
            { key: "materials_specs", label: "المواد والمواصفات المعتمدة", type: "textarea", rows: 2, width: "full" },
            {
              key: "concerns",
              label: "المشاكل أو المخاوف التي تريد فحصها",
              type: "textarea",
              rows: 4,
              width: "full",
              required: true,
              minLength: 20,
              placeholder: "مثال: أشك في كفاية أبعاد الجسور في الطابق الأول، وأريد التأكد من عدم تعارض مسارات التكييف مع الجسور.",
            },
            notesField,
          ],
        },
      ],
    },
    {
      key: "files",
      title: "المرفقات",
      sections: [
        {
          key: "arch",
          title: "المعماري والواجهات",
          showIf: { field: "drawing_types", includesAny: ["architectural", "facades", "interior"] },
          fields: [
            {
              key: "f_plans",
              label: "المساقط المعمارية",
              type: "attachment",
              accept: ["drawing"],
              requiredIf: { field: "drawing_types", includes: "architectural" },
            },
            { key: "f_elevations", label: "الواجهات", type: "attachment", accept: ["drawing", "image"], requiredIf: dt("facades") },
            { key: "f_sections", label: "المقاطع", type: "attachment", accept: ["drawing"] },
            { key: "f_interior", label: "مخططات التصميم الداخلي", type: "attachment", accept: ["drawing", "image"], showIf: dt("interior"), required: true },
          ],
        },
        {
          key: "struct",
          title: "الإنشائي",
          showIf: dt("structural"),
          fields: [
            { key: "f_foundations", label: "مخططات الأسس", type: "attachment", accept: ["drawing"], required: true },
            { key: "f_frame", label: "الأعمدة والجسور والسقوف", type: "attachment", accept: ["drawing"], required: true },
            { key: "f_rebar", label: "تفاصيل التسليح", type: "attachment", accept: ["drawing"] },
            { key: "f_calcs", label: "الحسابات الإنشائية", type: "attachment", accept: ["doc", "sheet"] },
            { key: "f_soil", label: "تقرير التربة", type: "attachment", accept: ["doc"] },
          ],
        },
        {
          key: "mep",
          title: "الخدمات",
          showIf: { field: "drawing_types", includesAny: ["electrical", "plumbing_mech"] },
          fields: [
            { key: "f_electrical", label: "مخططات الكهرباء", type: "attachment", accept: ["drawing"], showIf: dt("electrical"), required: true },
            { key: "f_plumbing_mech", label: "مخططات الصحيات والميكانيك", type: "attachment", accept: ["drawing"], showIf: dt("plumbing_mech"), required: true },
          ],
        },
        {
          key: "other",
          title: "مستندات أخرى",
          fields: [
            { key: "f_specs", label: "المواصفات", type: "attachment", accept: ["doc"] },
            {
              key: "f_previous_review",
              label: "تقرير المراجعة السابقة",
              type: "attachment",
              accept: ["doc"],
              showIf: { field: "review_types", includes: "previous_revisions" },
              required: true,
            },
          ],
        },
      ],
    },
    { key: "review", title: "المراجعة والإرسال", sections: [finalConsents()] },
  ],
};
