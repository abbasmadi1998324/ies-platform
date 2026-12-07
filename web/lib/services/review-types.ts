/**
 * أنواع خدمة مراجعة التصاميم — تُستخدم في صفحة الخدمة (البطاقات) وفي نموذج الطلب.
 * لا تحتوي مكونات واجهة حتى يمكن استيرادها في الخادم والمتصفح.
 */
export type ReviewTypeIcon = "plans" | "facade" | "structure" | "electric" | "plumbing" | "interior";

export type ReviewType = {
  value: string;
  label: string;
  /** وصف مختصر جداً يظهر في البطاقة */
  description: string;
  /** ما تشمله المراجعة */
  points: string[];
  icon: ReviewTypeIcon;
};

export const reviewTypes: ReviewType[] = [
  {
    value: "architectural_2d",
    label: "مراجعة المخططات المعمارية 2D",
    description: "توزيع الغرف والأبعاد والحركة داخل المبنى",
    points: ["توزيع الغرف والفراغات", "الأبعاد والمساحات", "الحركة والوظائف المعمارية"],
    icon: "plans",
  },
  {
    value: "facades",
    label: "مراجعة الواجهات المعمارية",
    description: "الشكل الخارجي وتناسق الواجهة وموادها",
    points: ["التصميم الخارجي للواجهة", "التناسق المعماري", "المواد والتفاصيل الظاهرة بالتصميم"],
    icon: "facade",
  },
  {
    value: "structural",
    label: "مراجعة التصميم الإنشائي",
    description: "المخططات الإنشائية وتوزيع العناصر",
    points: ["المخططات الإنشائية", "توزيع العناصر الإنشائية", "التفاصيل والملاحظات الإنشائية"],
    icon: "structure",
  },
  {
    value: "electrical",
    label: "مراجعة التصميم الكهربائي",
    description: "الإنارة والمفاتيح والمقابس والتوزيعات",
    points: ["توزيع الإنارة", "مواقع المفاتيح والمقابس", "التوزيعات الكهربائية بالمخططات"],
    icon: "electric",
  },
  {
    value: "plumbing",
    label: "مراجعة التصميم الصحي",
    description: "التغذية والصرف ومواقع التجهيزات الصحية",
    points: ["مخططات التغذية والصرف الصحي", "مواقع التجهيزات الصحية", "التوزيعات الصحية"],
    icon: "plumbing",
  },
  {
    value: "interior",
    label: "مراجعة التصميم الداخلي",
    description: "الأثاث والألوان والخامات داخل الفراغات",
    points: ["توزيع الأثاث", "التصميم الداخلي للفراغات", "الألوان والخامات والتفاصيل"],
    icon: "interior",
  },
];

export const reviewTypeOf = (value: unknown) => reviewTypes.find((t) => t.value === value);
