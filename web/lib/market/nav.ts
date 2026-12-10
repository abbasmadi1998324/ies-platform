/** تنقل سوق الخدمات الهندسية (التنقل السابق محفوظ في lib/data/services.ts → navLinks) */
export const marketNav = [
  { label: "الخدمات", href: "/services" },
  { label: "المهندسون", href: "/engineers" },
  { label: "الشركات والمكاتب", href: "/companies" },
  { label: "الأدوات المجانية", href: "/tools" },
  { label: "كيف تعمل المنصة", href: "/#how" },
] as const;

export const footerLinks = {
  platform: [
    { label: "جميع الخدمات", href: "/services" },
    { label: "التخصصات الهندسية", href: "/specialties" },
    { label: "المهندسون", href: "/engineers" },
    { label: "الشركات والمكاتب", href: "/companies" },
    { label: "البحث", href: "/search" },
  ],
  more: [
    { label: "الأدوات المجانية", href: "/tools" },
    { label: "كيف تعمل المنصة", href: "/#how" },
    { label: "الأسئلة الشائعة", href: "/#faq" },
    { label: "الأقسام السابقة", href: "/legacy" },
  ],
} as const;

/**
 * القائمة الرئيسية المجمّعة (المرحلة 1 — واجهة فقط). الأدوات والسوق هما الأساس التشغيلي فيظهران أولاً.
 * العناصر ذات status "soon" تُعرض «قريباً» ولا تحتوي نماذج أو تسجيلاً.
 */
export type NavItem = { label: string; href: string; description?: string; icon?: string; status?: "soon" | "partial" };
export type NavGroup = { key: string; label: string; href: string; items: NavItem[]; footer?: NavItem };

export const mainNav: NavGroup[] = [
  {
    key: "tools",
    label: "أدوات IES",
    href: "/tools",
    items: [
      { label: "حصر الكميات", href: "/quantities", description: "حصر تقديري من المخطط المعماري وفضاءاته", icon: "Calculator" },
      { label: "منشئ العقود", href: "/contracts", description: "مواصفات عقد مقاولة بصيغة عراقية وملف PDF", icon: "FileSignature" },
      { label: "حاسبات وأدوات تقدير", href: "/tools#next", description: "حاسبات هندسية وتقدير كلفة ومواد", icon: "Ruler", status: "soon" },
    ],
    footer: { label: "كل الأدوات", href: "/tools" },
  },
  {
    key: "market",
    label: "السوق الهندسي",
    href: "/services",
    items: [
      { label: "جميع الخدمات", href: "/services", description: "عشرة أقسام من التصميم حتى الإشراف والمقاولات", icon: "LayoutGrid" },
      { label: "التخصصات الهندسية", href: "/specialties", description: "تصفح المهندسين والشركات حسب التخصص", icon: "Compass" },
      { label: "كيف يعمل السوق", href: "/#how", description: "الطلب، العروض، الاتفاق، التنفيذ والتسليم", icon: "ListChecks" },
      { label: "انضم كمقدم خدمة", href: "/join", description: "للمهندسين والمكاتب والشركات", icon: "BadgeCheck" },
    ],
    footer: { label: "اطلب خدمة هندسية", href: "/services" },
  },
  {
    key: "network",
    label: "المهندسون والشركات",
    href: "/engineers",
    items: [
      { label: "المهندسون", href: "/engineers", description: "ملفات مهنية بالتخصصات والخدمات والتوثيق", icon: "UserRound" },
      { label: "الشركات والمكاتب", href: "/companies", description: "مكاتب هندسية وشركات تصميم ومقاولات", icon: "Building2" },
    ],
  },
  {
    key: "grow",
    label: "التعلّم والمهن",
    href: "/academy",
    items: [
      { label: "الأكاديمية", href: "/academy", description: "دورات وورش وتطوير مهني", icon: "GraduationCap", status: "soon" },
      { label: "الوظائف والتدريب", href: "/careers", description: "فرص عمل وتدريب للمهندسين والطلاب", icon: "Briefcase", status: "soon" },
      { label: "الموارد والمنتجات", href: "/resources", description: "موارد مجانية اليوم، ومنتجات رقمية لاحقاً", icon: "Library", status: "partial" },
    ],
  },
];
