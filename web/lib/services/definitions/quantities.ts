import type { Field, FormDefinition, Step } from "../form-types";
import { finalConsents, keysOf, legacySectionsOf, notesField, o, projectTypes } from "./common";
import { quantitiesFormV1 } from "./v1/quantities-v1";
import { drawingKinds } from "@/lib/takeoff/drawings";
import { groupKeys, groupTitles } from "@/lib/takeoff/types";

/**
 * «حصر كميات بمخططات كاملة» (الإصدار 2) — المسار الأول من قسم حصر الكميات: الكميات من المخططات الفعلية.
 * المسار الثاني «بمخططات محدودة» في /quantities/estimate (المخطط المعماري + فضاءاته + مكتبة البيانات الهندسية).
 * المخطط المعماري مطلوب في المسارين. بيانات الطوابق هي نفسها: مساحة وارتفاع كل طابق، والإجمالي يُحسب ولا يُطلب.
 * لا يُشترط اكتمال المخططات: يُعرض أثر كل مخطط ناقص على الحصر.
 */

const steps: Step[] = [
  {
    key: "project",
    title: "بيانات المشروع",
    sections: [
      {
        key: "basics",
        fields: [
          { key: "project_name", label: "اسم المشروع", type: "text", required: true, maxLength: 150, placeholder: "مثال: بيت سكني — حي الجامعة" },
          { key: "project_type", label: "نوع المشروع", type: "select", options: projectTypes, required: true, placeholder: "اختر" },
          { key: "governorate", label: "المحافظة", type: "governorate", required: true },
          { key: "project_address", label: "موقع المشروع", type: "text", required: true, maxLength: 300, placeholder: "المدينة، الحي، أقرب نقطة دالة" },
          { key: "land_area", label: "مساحة الأرض", type: "number", unit: "م²", min: 1, max: 10_000_000 },
          { key: "frontage", label: "واجهة الأرض", type: "number", unit: "م", min: 1, max: 10_000 },
          { key: "depth", label: "عمق الأرض", type: "number", unit: "م", min: 1, max: 10_000 },
        ],
      },
      {
        key: "floors",
        title: "الطوابق",
        description: "مساحة البناء الفعلية وارتفاع كل طابق. الإجمالي يُحسب تلقائياً.",
        fields: [
          {
            key: "floor_list",
            label: "الطوابق",
            type: "repeat",
            required: true,
            minItems: 1,
            maxItems: 30,
            itemLabel: "طابق",
            addLabel: "إضافة طابق",
            fields: [
              { key: "name", label: "الطابق", type: "text", required: true, maxLength: 60, placeholder: "مثال: الطابق الأرضي" },
              { key: "area", label: "مساحة البناء", type: "number", unit: "م²", min: 1, max: 1_000_000, required: true },
              { key: "height", label: "الارتفاع", type: "number", unit: "م", min: 2, max: 20, required: true },
            ],
          },
        ],
      },
    ],
  },
  {
    key: "drawings",
    title: "المخططات",
    description: "المخطط المعماري مطلوب — لا يُقبل طلب حصر بدونه. ارفع معه الإنشائي والكهربائي والصحي والواجهات والتفاصيل لتُستخرج الكميات من المخططات الفعلية.",
    sections: [
      {
        key: "files",
        fields: [
          ...drawingKinds.map(
            (k): Field => ({
              key: k.key,
              label: k.label,
              type: "attachment",
              accept: k.key === "f_details" ? ["drawing", "image", "doc"] : ["drawing", "image"],
              maxFiles: 20,
              required: k.key === "f_architectural",
              hint: k.key === "f_architectural" ? "مطلوب: PDF أو DWG أو صور واضحة." : `اختياري — ${k.impact}`,
            }),
          ),
          { key: "f_other", label: "مستندات أخرى", type: "attachment", accept: ["doc", "sheet", "image"], maxFiles: 10, hint: "اختياري: مواصفات فنية، جدول كميات سابق، تقرير تربة." },
          { key: "coverage", label: "أثر المخططات", type: "takeoff-coverage", groupsField: "groups", width: "full" },
        ],
      },
    ],
  },
  {
    key: "scope",
    title: "نطاق الحصر",
    sections: [
      {
        key: "scope",
        fields: [
          {
            key: "groups",
            label: "المجموعات المطلوب حصرها",
            type: "multiselect",
            required: true,
            width: "full",
            selectAllValue: "__all",
            options: groupKeys.map((g) => ({ value: g, label: groupTitles[g] })),
          },
          {
            key: "output",
            label: "التقرير المطلوب",
            type: "radio",
            required: true,
            width: "full",
            options: o([
              ["quantities", "كميات ومواد فقط"],
              ["with_specs", "كميات مع وصف المواصفات لكل بند"],
            ]),
          },
          { key: "desired_date", label: "موعد التسليم المرغوب", type: "date", future: true },
          notesField,
        ],
      },
    ],
  },
];

export const quantitiesForm: FormDefinition = {
  version: 2,
  title: (d) => (typeof d.project_name === "string" && d.project_name.trim() ? d.project_name.trim().slice(0, 120) : undefined),
  steps: [
    ...steps,
    {
      key: "legacy",
      legacy: true,
      title: "بيانات النموذج السابق",
      description: "للاطلاع فقط (يظهر لفريق المنصة): بيانات أُدخلت بالنموذج السابق قبل التحديث.",
      showIf: { field: "takeoff_mode", exists: true },
      sections: legacySectionsOf(quantitiesFormV1, keysOf(steps)),
    },
    {
      key: "review",
      title: "المراجعة والإرسال",
      sections: [
        finalConsents({
          key: "consent_accuracy",
          label: "أفهم أن دقة الحصر تعتمد على اكتمال المخططات المرفقة، وأن ما لا يتوفر مخططه يُقدَّر ويُذكر في التقرير، وأن الجدول يخضع للمراجعة الهندسية ولا يُعد مطابقاً بنسبة 100% للتنفيذ.",
          type: "consent",
          required: true,
          width: "full",
        }),
      ],
    },
  ],
};
