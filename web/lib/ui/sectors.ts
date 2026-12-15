import { Briefcase, Calculator, FileSignature, GraduationCap, Library, Store, Users, type LucideIcon } from "lucide-react";

/**
 * سجل عرض أقسام المنصة — مصدر واحد للقائمة العلوية والصفحة الرئيسية والتذييل.
 * هذا ملف واجهة فقط: لا يمنح صلاحية ولا يفعّل ميزة.
 * الحالة:
 *   available — يعمل فعلاً اليوم
 *   partial   — جزء منه يعمل (يُذكر ما يعمل) والباقي قريباً
 *   soon      — غير مطلق: يُعرض «قريباً» دون نماذج أو تسجيل أو بيانات
 * لا تغيّر حالة قسم إلى available قبل أن تعمل وظائفه الخلفية فعلاً.
 */
export type SectorStatus = "available" | "partial" | "soon";

export type Sector = {
  key: "tools" | "marketplace" | "network" | "academy" | "careers" | "resources";
  name: string;
  latin: string;
  short: string;
  description: string;
  href: string;
  icon: LucideIcon;
  status: SectorStatus;
  /** ما يعمل اليوم داخل القسم (للأقسام المتاحة أو الجزئية) */
  live?: string[];
};

export const SECTORS: Sector[] = [
  {
    key: "tools",
    name: "الأدوات الهندسية",
    latin: "IES Tools",
    short: "أدوات هندسية رقمية تعمل مباشرة",
    description: "أدوات تقدمها المنصة نفسها بإدخال البيانات والحساب الآلي: حصر كميات تقديري من المخطط، ومنشئ مواصفات عقود المقاولة.",
    href: "/tools",
    icon: Calculator,
    status: "available",
    live: ["حصر الكميات", "منشئ العقود"],
  },
  {
    key: "marketplace",
    name: "السوق الهندسي",
    latin: "IES Marketplace",
    short: "خدمات يقدمها مهندسون وشركات مؤهلون",
    description: "تقديم طلب خدمة هندسية، واستلام عروض من مهندسين وشركات مطابقين، ثم الاتفاق والتنفيذ والتسليم من مساحة عمل واحدة.",
    href: "/services",
    icon: Store,
    status: "available",
    live: ["الطلبات والعروض", "الاتفاقات ومساحة العمل", "التسليم والتقييمات"],
  },
  {
    key: "network",
    name: "المهندسون والشركات",
    latin: "Engineers & Firms",
    short: "ملفات مهنية موثّقة",
    description: "ملفات المهندسين والمكاتب والشركات الهندسية: التخصصات والخدمات والتوثيق والأعمال المكتملة عبر المنصة.",
    href: "/engineers",
    icon: Users,
    status: "available",
    live: ["ملفات المهندسين", "ملفات الشركات والمكاتب", "فرق الشركات"],
  },
  {
    key: "academy",
    name: "الأكاديمية",
    latin: "IES Academy",
    short: "دورات وورش وتطوير مهني",
    description: "دورات البرامج الهندسية والتصميم والتنفيذ وإدارة المشاريع، وبرامج تأهيل حديثي التخرج وطلاب الهندسة.",
    href: "/academy",
    icon: GraduationCap,
    status: "soon",
  },
  {
    key: "careers",
    name: "الوظائف والتدريب",
    latin: "IES Careers",
    short: "فرص عمل وتدريب هندسي",
    description: "وظائف هندسية وفرص لحديثي التخرج وتدريب صيفي لطلاب الهندسة، مع ملفات CV وPortfolio.",
    href: "/careers",
    icon: Briefcase,
    status: "soon",
  },
  {
    key: "resources",
    name: "الموارد والمنتجات",
    latin: "Resources & Products",
    short: "موارد مجانية ومنتجات رقمية",
    description: "أدوات مجانية متاحة اليوم، ولاحقاً نماذج وقوالب وملفات Excel وCAD وأدلة مواد البناء.",
    href: "/resources",
    icon: Library,
    status: "partial",
    live: ["الأدوات الهندسية"],
  },
];

export const sector = (key: Sector["key"]) => SECTORS.find((s) => s.key === key)!;

/** الأدوات الهندسية المتاحة فعلاً (الروابط من lib/legacy/sections → toolSections) */
export const TOOL_LINKS = [
  { label: "حصر الكميات", href: "/quantities", icon: Calculator, description: "حصر تقديري من المخطط المعماري وفضاءاته" },
  { label: "منشئ العقود", href: "/contracts", icon: FileSignature, description: "مواصفات عقد مقاولة بصيغة عراقية وملف PDF" },
] as const;
