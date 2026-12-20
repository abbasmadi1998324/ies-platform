/** تنقل سوق الخدمات الهندسية (التنقل السابق محفوظ في lib/data/services.ts → navLinks) */
export const marketNav = [
  { label: "الخدمات", href: "/services" },
  { label: "المهندسون", href: "/engineers" },
  { label: "الشركات والمكاتب", href: "/companies" },
  { label: "الأدوات الهندسية", href: "/tools" },
  { label: "إجراءات الطلب", href: "/#how" },
] as const;

/**
 * شريط القائمة الكحلي (الهوية الرسمية) بهذا الترتيب: الرئيسية · الخدمات (منسدلة: طلب تصميم، مراجعة التصميم، الاستشارات) · الأدوات الهندسية (منسدلة: حصر الكميات، العقود، المخطط 3D) ·
 * المهندسون والشركات · الوظائف (الأكاديمية مخفية حتى تحتوي دورات حقيقية؛ صفحتها باقية) · [أسعار المواد — تُضاف من الخادم حين تكون الصفحة متاحة] · عن المنصة.
 * match: مسارات إضافية يُعدّ العنصر نشطاً فيها.
 */
export type BarItem = { key: string; label: string; href: string; match?: string[]; menu?: NavItem[] };

export const navBar: { before: BarItem[]; after: BarItem[] } = {
  before: [
    { key: "home", label: "الرئيسية", href: "/" },
    {
      key: "services",
      label: "الخدمات",
      href: "/services",
      match: ["/specialties", "/requests"],
      menu: [
        { label: "طلب تصميم", href: "/services/design", description: "خارطة، واجهة، سيت كامل، داخلي، إنشائي، كهربائي، صحي", icon: "PencilRuler" },
        { label: "مراجعة التصميم", href: "/services/plan-review", description: "مراجعة معمارية أو إنشائية أو كهربائية أو صحية", icon: "FileSearch" },
        { label: "الاستشارات الهندسية", href: "/services/consulting", description: "استشارة تنفيذ أو معمارية أو إنشائية أو كهربائية أو صحية", icon: "MessagesSquare" },
      ],
    },
    {
      key: "tools",
      label: "الأدوات الهندسية",
      href: "/tools",
      match: ["/quantities", "/contracts", "/plan-3d"],
      menu: [
        { label: "حاسبة كلفة البناء", href: "/tools/cost", description: "كم يكلف بناء بيتك؟ هيكل أو تشطيب أو تسليم مفتاح", icon: "Wallet" },
        { label: "حصر الكميات", href: "/quantities", description: "حصر الكميات والمواد من المخطط تلقائياً", icon: "Calculator" },
        { label: "العقود الهندسية", href: "/contracts", description: "عقد بصيغة عراقية يصدر كملف PDF", icon: "FileSignature" },
        { label: "المخطط ثلاثي الأبعاد", href: "/plan-3d", description: "ارفع المسقط وشاهده مجسّماً 3D مجاناً", icon: "Box" },
        { label: "جميع الأدوات الهندسية", href: "/tools", description: "الأدوات المتاحة والأدوات قيد الإعداد", icon: "Ruler" },
      ],
    },
    { key: "network", label: "المهندسون والشركات", href: "/engineers", match: ["/companies", "/discover"] },
    {
      key: "providers",
      label: "انضم كمهندس",
      href: "/join",
      match: ["/join"],
      menu: [
        { label: "شلون تشتغل المنصة للمهندس", href: "/join", description: "الطلبات، العروض، الاتفاق، والعمولة", icon: "BadgeCheck" },
        { label: "سجّل كمهندس مستقل", href: "/register?type=engineer", description: "ملف مهني، خدماتك، وتصلك الطلبات المطابقة", icon: "HardHat" },
        { label: "سجّل مكتبك أو شركتك", href: "/register?type=company", description: "مكتب هندسي، شركة تصميم أو مقاولات، مع فريقك", icon: "Building2" },
        { label: "انشر وظيفة أو قدّم على وظيفة", href: "/careers", description: "فرص عمل وتدريب للمهندسين", icon: "Briefcase" },
      ],
    },
    { key: "careers", label: "الوظائف", href: "/careers" },
  ],
  after: [{ key: "about", label: "عن المنصة", href: "/about" }],
};

/** رقم خدمة العملاء في الشريط العلوي */
export const supportPhone = { display: "0778 272 2808", tel: "+9647782722808" };

export const footerLinks = {
  platform: [
    { label: "جميع الخدمات", href: "/services" },
    { label: "التخصصات الهندسية", href: "/specialties" },
    { label: "المهندسون", href: "/engineers" },
    { label: "الشركات والمكاتب", href: "/companies" },
    { label: "البحث", href: "/search" },
  ],
  more: [
    { label: "عن المنصة", href: "/about" },
    { label: "الأدوات الهندسية", href: "/tools" },
    { label: "إجراءات الطلب", href: "/#how" },
  ],
} as const;

/**
 * القائمة الرئيسية (إعادة التصميم — ديسمبر 2026):
 * الرئيسية · الأدوات الهندسية · السوق الهندسي · المهندسون والشركات · الأكاديمية · الوظائف · الموارد
 * المجموعة بلا عناصر (items فارغة) تُعرض رابطاً مباشراً. العناصر ذات status "soon" تُعرض «قريباً» ولا تحتوي نماذج أو تسجيلاً.
 */
export type NavItem = { label: string; href: string; description?: string; icon?: string; status?: "soon" | "partial" };
export type NavGroup = {
  key: string;
  label: string;
  href: string;
  items: NavItem[];
  /** سطر تعريفي يظهر في عمود القائمة الكبيرة */
  description?: string;
  icon?: string;
  status?: "soon" | "partial";
  footer?: NavItem;
};

export const mainNav: NavGroup[] = [
  { key: "home", label: "الرئيسية", href: "/", items: [], icon: "Home" },
  {
    key: "tools",
    label: "الأدوات الهندسية",
    href: "/tools",
    icon: "Calculator",
    description: "أدوات هندسية رقمية تعمل من المتصفح، مجاناً للأعضاء المسجّلين.",
    items: [
      { label: "حصر الكميات", href: "/quantities", description: "حصر تقديري من المخطط المعماري وفضاءاته", icon: "Calculator" },
      { label: "العقود الهندسية", href: "/contracts", description: "عقد بصيغة عراقية يصدر كملف PDF", icon: "FileSignature" },
      { label: "حاسبات وأدوات تقدير", href: "/tools#next", description: "حاسبات هندسية وتقدير كلفة ومواد", icon: "Ruler", status: "soon" },
    ],
    footer: { label: "كل الأدوات", href: "/tools" },
  },
  {
    key: "market",
    label: "السوق الهندسي",
    href: "/services",
    icon: "LayoutGrid",
    description: "اطلب خدمة هندسية، قارن العروض، ووقّع اتفاقاً مكتوباً وتابع التنفيذ.",
    items: [
      { label: "جميع الخدمات", href: "/services", description: "طلب تصميم، مراجعة التصميم، الاستشارات الهندسية", icon: "LayoutGrid" },
      { label: "التخصصات الهندسية", href: "/specialties", description: "تصفح المهندسين والشركات حسب التخصص", icon: "Compass" },
      { label: "إجراءات الطلب", href: "/#how", description: "تقديم الطلب، والعروض، والاتفاق، والتسليم", icon: "ListChecks" },
      { label: "الانضمام كمقدّم خدمة", href: "/join", description: "للمهندسين والمكاتب والشركات", icon: "BadgeCheck" },
    ],
    footer: { label: "تقديم طلب", href: "/services" },
  },
  {
    key: "network",
    label: "المهندسون والشركات",
    href: "/engineers",
    icon: "UserRound",
    description: "ملفات مهنية بالتخصصات والخدمات والتقييمات وحالة التوثيق.",
    items: [
      { label: "المهندسون", href: "/engineers", description: "ملفات مهنية بالتخصصات والخدمات والتوثيق", icon: "UserRound" },
      { label: "الشركات والمكاتب", href: "/companies", description: "مكاتب هندسية وشركات تصميم ومقاولات", icon: "Building2" },
      { label: "ابحث عن مهندس أو شركة", href: "/discover", description: "بحث وتصفية موحّدة بالتخصص والمحافظة والخبرة والتوثيق", icon: "Compass" },
    ],
    footer: { label: "ابحث عن مهندس أو شركة", href: "/discover" },
  },
  { key: "academy", label: "الأكاديمية", href: "/academy", items: [], icon: "GraduationCap", status: "soon", description: "دورات وورش وتطوير مهني" },
  { key: "careers", label: "الوظائف", href: "/careers", items: [], icon: "Briefcase", status: "soon", description: "فرص عمل وتدريب للمهندسين والطلاب" },
  { key: "resources", label: "الموارد", href: "/resources", items: [], icon: "Library", status: "partial", description: "موارد مجانية اليوم، ومنتجات رقمية لاحقاً" },
];
