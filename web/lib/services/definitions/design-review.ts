import type { FormDefinition } from "../form-types";
import { finalConsents, legacySectionsOf, o } from "./common";
import { reviewTypes, reviewTypeOf } from "../review-types";
import { designReviewFormV1 } from "./v1/design-review-v1";

/**
 * مراجعة التصاميم (الإصدار 2) — نموذج قصير لاستلام الطلب الأولي:
 * نوع المراجعة ← الاسم والرقم والموقع والمساحة ← الطوابق والغرف والملفات والملاحظات.
 * التفاصيل الفنية تُجمع لاحقاً بالتواصل المباشر مع العميل.
 */

export const designReviewForm: FormDefinition = {
  version: 2,
  singlePage: true,
  title: (d) => {
    const t = reviewTypeOf(d.review_type)?.label;
    const city = typeof d.city === "string" && d.city.trim() ? d.city.trim() : undefined;
    return t ? (city ? `${t} — ${city}` : t) : undefined;
  },
  steps: [
    {
      key: "type",
      title: "نوع المراجعة",
      description: "اختر ما تريد مراجعته. إذا تحتاج أكثر من نوع، اذكر ذلك في الملاحظات.",
      sections: [
        {
          key: "type",
          fields: [
            {
              key: "review_type",
              label: "نوع المراجعة",
              type: "radio",
              display: "cards",
              required: true,
              width: "full",
              options: reviewTypes.map((t) => ({ value: t.value, label: t.label, description: t.description, points: t.points, icon: t.icon })),
            },
          ],
        },
      ],
    },
    {
      key: "info",
      title: "بياناتك",
      contact: true,
      sections: [
        {
          key: "location",
          fields: [
            { key: "governorate", label: "المحافظة", type: "governorate", required: true },
            { key: "city", label: "المدينة أو العنوان", type: "text", required: true, placeholder: "مثال: الكرادة، بغداد" },
            { key: "land_area", label: "مساحة الأرض", type: "number", unit: "م²", min: 1, max: 10_000_000, required: true, placeholder: "مثال: 200" },
          ],
        },
      ],
    },
    {
      key: "design",
      title: "التصميم",
      sections: [
        {
          key: "design",
          fields: [
            { key: "floors", label: "عدد الطوابق", type: "number", integer: true, min: 1, max: 200, required: true, placeholder: "مثال: 2" },
            {
              key: "bedrooms",
              label: "عدد غرف النوم",
              type: "number",
              integer: true,
              min: 0,
              max: 500,
              required: true,
              placeholder: "مثال: 4",
              hint: "اكتب 0 إذا كان المبنى غير سكني.",
            },
            {
              key: "f_design",
              label: "التصميم المراد مراجعته",
              type: "attachment",
              accept: ["drawing", "image"],
              maxFiles: 20,
              required: true,
              hint: "يمكنك إرفاق أكثر من ملف: مخططات PDF أو DWG أو صور JPG وPNG.",
            },
            {
              key: "additional_notes",
              label: "ملاحظات أو تفاصيل إضافية",
              type: "textarea",
              rows: 4,
              width: "full",
              maxLength: 4000,
              placeholder: "اكتب أي شيء تريد توضيحه عن التصميم أو المشكلة التي تريد مراجعتها.",
            },
          ],
        },
        {
          key: "optional",
          title: "معلومات اختيارية",
          description: "إن وجدت — يمكنك تركها.",
          fields: [
            {
              key: "design_status",
              label: "هل التصميم جديد أم منفّذ سابقاً؟",
              type: "radio",
              options: o([
                ["new", "تصميم جديد لم يُنفّذ"],
                ["executed", "منفّذ أو قيد التنفيذ"],
              ]),
            },
            {
              key: "focus_issue",
              label: "هل توجد مشكلة معينة تريد التركيز عليها؟",
              type: "text",
              width: "full",
              maxLength: 300,
              placeholder: "مثال: الصالة صغيرة، أو الدرج غير مريح",
            },
          ],
        },
      ],
    },
    {
      key: "legacy",
      legacy: true,
      title: "بيانات النموذج السابق",
      description: "للاطلاع فقط (يظهر لفريق المنصة): بيانات أُدخلت بالنموذج السابق قبل التحديث.",
      showIf: { field: "drawing_types", exists: true },
      sections: legacySectionsOf(
        designReviewFormV1,
        new Set(["review_type", "governorate", "city", "land_area", "floors", "bedrooms", "f_design", "additional_notes", "design_status", "focus_issue", "consent_terms"]),
      ),
    },
    { key: "review", title: "الإرسال", sections: [finalConsents()] },
  ],
};
