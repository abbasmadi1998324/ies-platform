import type { FieldOption, FormField } from "@/lib/forms/types";
import type { ServiceSlug } from "./services";

const toOptions = (labels: string[]): FieldOption[] => labels.map((label) => ({ value: label, label }));

export const governorates = toOptions([
  "البصرة",
  "بغداد",
  "نينوى",
  "أربيل",
  "السليمانية",
  "دهوك",
  "كركوك",
  "الأنبار",
  "صلاح الدين",
  "ديالى",
  "بابل",
  "كربلاء",
  "النجف",
  "واسط",
  "القادسية",
  "ذي قار",
  "ميسان",
  "المثنى",
]);

const projectType: FormField = {
  name: "projectType",
  label: "نوع المشروع",
  type: "select",
  required: true,
  placeholder: "اختر نوع المشروع",
  options: toOptions(["سكني", "تجاري", "صناعي", "حكومي أو خدمي", "أخرى"]),
};

const area = (label = "المساحة التقريبية"): FormField => ({
  name: "area",
  label,
  type: "number",
  min: 1,
  max: 1_000_000,
  suffix: "م²",
  placeholder: "مثال: 250",
});

const floors: FormField = {
  name: "floors",
  label: "عدد الطوابق",
  type: "number",
  min: 1,
  max: 100,
  placeholder: "مثال: 2",
};

const budget: FormField = {
  name: "budget",
  label: "الميزانية التقديرية",
  type: "select",
  placeholder: "اختر نطاق الميزانية",
  options: toOptions([
    "أقل من 50 مليون دينار",
    "50 – 150 مليون دينار",
    "150 – 500 مليون دينار",
    "أكثر من 500 مليون دينار",
    "غير محددة بعد",
  ]),
};

/** حقول التواصل المشتركة بين كل الخدمات */
export const contactFields: FormField[] = [
  { name: "fullName", label: "الاسم الكامل", type: "text", required: true, minLength: 3, placeholder: "الاسم الثلاثي" },
  {
    name: "phone",
    label: "رقم الموبايل",
    type: "tel",
    required: true,
    placeholder: "07XXXXXXXXX",
    hint: "يفضّل رقم متاح على واتساب",
  },
  { name: "email", label: "البريد الإلكتروني", type: "email", placeholder: "name@example.com" },
  {
    name: "governorate",
    label: "المحافظة",
    type: "select",
    required: true,
    options: governorates,
    defaultValue: "البصرة",
  },
];

/** حقول تفاصيل المشروع الخاصة بكل خدمة */
export const serviceFormFields: Record<ServiceSlug, FormField[]> = {
  tenders: [
    projectType,
    { name: "location", label: "موقع المشروع", type: "text", required: true, placeholder: "المنطقة أو الحي" },
    area(),
    budget,
    {
      name: "startTime",
      label: "الموعد المتوقع لبدء التنفيذ",
      type: "select",
      required: true,
      placeholder: "اختر الموعد",
      options: toOptions(["فوراً", "خلال شهر", "خلال 1 – 3 أشهر", "بعد أكثر من 3 أشهر"]),
    },
    {
      name: "hasDrawings",
      label: "هل لديك مخططات جاهزة؟",
      type: "radio",
      required: true,
      options: toOptions(["نعم", "جزئياً", "لا"]),
    },
    {
      name: "details",
      label: "وصف الأعمال المطلوبة",
      type: "textarea",
      required: true,
      minLength: 20,
      rows: 5,
      width: "full",
      placeholder: "مثال: بناء هيكل كونكريتي لدار سكنية بطابقين مع أعمال الطابوق واللبخ…",
    },
  ],

  quantities: [
    projectType,
    {
      name: "scope",
      label: "نطاق الحصر",
      type: "checkbox-group",
      required: true,
      width: "full",
      options: toOptions([
        "الهيكل الإنشائي",
        "الأعمال المعمارية والتشطيبات",
        "الأعمال الكهربائية",
        "الأعمال الميكانيكية والصحية",
      ]),
    },
    area("المساحة الكلية للبناء"),
    floors,
    {
      name: "hasDrawings",
      label: "هل المخططات متوفرة؟",
      type: "radio",
      required: true,
      options: toOptions(["نعم، كاملة", "جزئياً", "لا"]),
      width: "full",
    },
    {
      name: "details",
      label: "ملاحظات إضافية",
      type: "textarea",
      rows: 4,
      width: "full",
      placeholder: "أي تفاصيل تساعدنا على فهم المطلوب",
    },
  ],

  "design-review": [
    projectType,
    {
      name: "designStage",
      label: "مرحلة التصميم",
      type: "select",
      required: true,
      placeholder: "اختر المرحلة",
      options: toOptions(["تصميم مبدئي", "تصميم تفصيلي", "جاهز للتنفيذ"]),
    },
    {
      name: "disciplines",
      label: "المخططات المطلوب مراجعتها",
      type: "checkbox-group",
      required: true,
      width: "full",
      options: toOptions(["معماري", "إنشائي", "كهربائي", "ميكانيكي وصحي"]),
    },
    area(),
    floors,
    {
      name: "details",
      label: "ما الذي تريد التركيز عليه في المراجعة؟",
      type: "textarea",
      rows: 4,
      width: "full",
      placeholder: "مثال: التأكد من سلامة التصميم الإنشائي وتقليل الكلفة",
    },
  ],

  "design-request": [
    projectType,
    {
      name: "designTypes",
      label: "التصاميم المطلوبة",
      type: "checkbox-group",
      required: true,
      width: "full",
      options: toOptions(["معماري", "إنشائي", "كهربائي", "ميكانيكي وصحي", "تصميم داخلي", "واجهات"]),
    },
    area("مساحة الأرض"),
    floors,
    budget,
    {
      name: "location",
      label: "موقع الأرض",
      type: "text",
      placeholder: "المنطقة أو الحي",
    },
    {
      name: "details",
      label: "وصف فكرة المشروع",
      type: "textarea",
      required: true,
      minLength: 20,
      rows: 5,
      width: "full",
      placeholder: "مثال: دار سكنية لعائلة من 6 أفراد، 4 غرف نوم، مع حديقة أمامية…",
    },
  ],
};
