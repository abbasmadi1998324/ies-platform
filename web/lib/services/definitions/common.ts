import type { Field, Option, Section } from "../form-types";

export const o = (pairs: [string, string][]): Option[] => pairs.map(([value, label]) => ({ value, label }));

export const projectTypes = o([
  ["residential", "سكني"],
  ["commercial", "تجاري"],
  ["mixed", "سكني تجاري"],
  ["industrial", "صناعي"],
  ["educational", "تعليمي"],
  ["health", "صحي"],
  ["governmental", "حكومي أو خدمي"],
  ["other", "أخرى"],
]);

export const structuralSystems = o([
  ["rc_frame", "هيكل كونكريتي"],
  ["load_bearing", "جدران حاملة"],
  ["steel", "هيكل حديدي"],
  ["mixed", "مختلط"],
  ["unknown", "غير معروف"],
]);

export const codeReferences = o([
  ["iraqi", "الكود العراقي"],
  ["aci", "ACI الأمريكي"],
  ["other", "أخرى"],
  ["unspecified", "غير محدد"],
]);

export const locationFields: Field[] = [
  { key: "governorate", label: "المحافظة", type: "governorate", required: true },
  { key: "city", label: "المدينة / القضاء", type: "text", required: true },
  { key: "district", label: "المنطقة / الحي", type: "text" },
];

export const drawingFile = ["drawing"] as const;

/** الإقرارات الختامية المشتركة */
export function finalConsents(extra?: Field): Section {
  return {
    key: "consents",
    title: "الإقرارات",
    fields: [
      ...(extra ? [extra] : []),
      {
        key: "consent_terms",
        label: "أوافق على الشروط والأحكام وسياسة الخصوصية، وعلى تواصل فريق المنصة معي بخصوص هذا الطلب.",
        type: "consent",
        required: true,
        width: "full",
      },
    ],
  };
}

export const notesField: Field = {
  key: "additional_notes",
  label: "ملاحظات إضافية",
  type: "textarea",
  rows: 3,
  width: "full",
};
