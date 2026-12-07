/**
 * أنواع خدمة طلب التصميم الهندسي وأنماط الواجهات — تُستخدم في صفحة الخدمة (البطاقات) ونموذج الطلب.
 * الصور رسوم توضيحية في public/images/design — لاستبدالها بصور فوتوغرافية ضع الملف وغيّر المسار هنا فقط.
 */
export type DesignType = {
  value: "arch_2d" | "arch_facade" | "integrated" | "structural" | "interior";
  label: string;
  description: string;
  points: string[];
  image: string;
};

export const designTypes: DesignType[] = [
  {
    value: "arch_2d",
    label: "خرائط معمارية 2D",
    description: "توزيع الطوابق والغرف حسب أرضك ومتطلباتك",
    points: ["مخطط لكل طابق", "توزيع الفراغات والأبعاد", "حسب اتجاه الواجهة وأبعاد الأرض"],
    image: "/images/design/arch-2d.svg",
  },
  {
    value: "arch_facade",
    label: "خرائط معمارية وتصميم واجهة",
    description: "الخرائط مع تصميم الواجهة، أو تصميم واجهة فقط لمخططك",
    points: ["خرائط مع تصميم واجهة", "أو تصميم واجهة فقط", "اختيار نمط الواجهة والتشطيب"],
    image: "/images/design/arch-facade.svg",
  },
  {
    value: "integrated",
    label: "تصميم معماري متكامل",
    description: "الخرائط والواجهة مع مخططات الخدمات كاملة",
    points: ["خرائط 2D وتصميم واجهة", "الكهرباء والصحيات", "الكاميرات والتبريد والتكييف"],
    image: "/images/design/integrated.svg",
  },
  {
    value: "structural",
    label: "تصميم إنشائي",
    description: "التصميم الإنشائي على مخططك المعماري",
    points: ["أرفق المخطط المعماري", "يتولى فريقنا المختص التصميم والتسليح", "ملاحظاتك الخاصة إن وجدت"],
    image: "/images/design/structural.svg",
  },
  {
    value: "interior",
    label: "تصميم داخلي",
    description: "تصميم المساحات الداخلية والأثاث والخامات",
    points: ["تحدد المساحات المطلوبة", "صور المساحات الحالية", "صور مرجعية لتصاميم تعجبك"],
    image: "/images/design/interior.svg",
  },
];

export const facadeStyles = [
  { value: "classic", label: "كلاسيك", description: "أعمدة وأقواس وزخارف", image: "/images/design/facade-classic.svg" },
  { value: "modern", label: "مودرن", description: "كتل بسيطة وزجاج واسع", image: "/images/design/facade-modern.svg" },
  { value: "neo_classic", label: "نيو كلاسيك", description: "روح كلاسيكية بخطوط مبسطة", image: "/images/design/facade-neoclassic.svg" },
  { value: "other", label: "نمط آخر", description: "تراثي أو مزيج — اكتبه بنفسك", image: "/images/design/facade-other.svg" },
];

export const designTypeOf = (value: unknown) => designTypes.find((t) => t.value === value);

/** الأنواع التي تحتاج بيانات الأرض والطوابق (خرائط معمارية) */
export const NEEDS_LAND = ["arch_2d", "arch_facade", "integrated"] as const;
