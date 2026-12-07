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
