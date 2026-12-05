import type { LucideIcon } from "lucide-react";
import { FileSignature, FileSearch, PencilRuler, Ruler } from "lucide-react";

export type Service = {
  number: string;
  icon: LucideIcon;
  title: string;
  description: string;
  tag: string;
};

export const services: Service[] = [
  {
    number: "01",
    icon: FileSignature,
    title: "التندرات والعقود",
    description: "أنشئ طلب مشروعك، واستقبل عروض المقاولين والشركات، وقارن بينها بوضوح",
    tag: "لأصحاب المشاريع",
  },
  {
    number: "02",
    icon: Ruler,
    title: "حصر الكميات",
    description: "احصل على حصر دقيق ومنظم لكميات المواد والأعمال المطلوبة لمشروعك",
    tag: "الكميات والتكاليف",
  },
  {
    number: "03",
    icon: FileSearch,
    title: "مراجعة التصاميم",
    description: "اطلب مراجعة مخططاتك الهندسية من مهندسين مختصين قبل التنفيذ",
    tag: "التدقيق الهندسي",
  },
  {
    number: "04",
    icon: PencilRuler,
    title: "طلب التصميم الهندسي",
    description: "تواصل مع مهندسين ومكاتب متخصصة للحصول على تصميم يناسب مشروعك",
    tag: "التصميم الهندسي",
  },
];

export const steps = [
  {
    number: "01",
    title: "أنشئ طلبك",
    description: "حدد نوع الخدمة وأدخل تفاصيل مشروعك واحتياجاتك",
  },
  {
    number: "02",
    title: "استقبل العروض",
    description: "اطلع على عروض المهندسين ومقدمي الخدمات",
  },
  {
    number: "03",
    title: "قارن واختر",
    description: "راجع التفاصيل واختر العرض المناسب لمشروعك",
  },
  {
    number: "04",
    title: "تابع مشروعك",
    description: "تابع مراحل العمل وتواصل مع مقدم الخدمة",
  },
];

export const navLinks = [
  { label: "الرئيسية", href: "/" },
  { label: "الخدمات", href: "/#services" },
  { label: "كيف تعمل المنصة", href: "/#how" },
  { label: "عن المنصة", href: "/#about" },
  { label: "تواصل معنا", href: "/#contact" },
];
