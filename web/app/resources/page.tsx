import type { Metadata } from "next";
import { BookOpen, Calculator, FileSignature, GraduationCap, HardHat, Store } from "lucide-react";
import SectorLanding from "@/components/sectors/SectorLanding";

export const metadata: Metadata = {
  title: "الموارد والمنتجات الهندسية",
  description: "موارد هندسية مجانية متاحة الآن (حصر الكميات والعقود الهندسية)، ومنتجات رقمية وقوالب هندسية قيد الإعداد.",
  alternates: { canonical: "/resources" },
};

export default function ResourcesPage() {
  return (
    <SectorLanding
      sectorKey="resources"
      headline="أدوات هندسية مجانية تعمل اليوم، وموارد ومنتجات رقمية قيد الإعداد"
      intro="المتاح الآن أداتان مجانيتان تعملان فعلاً: حصر الكميات والعقود الهندسية. أما الموارد التعليمية والمنتجات الرقمية المدفوعة (قوالب وملفات وجداول) فهي مخططة ولم تُطلق بعد، ولا يوجد فيها تحميل أو بيع حالياً."
      available={[
        { href: "/quantities", label: "حصر الكميات", text: "حصر تقديري مجاني من المخطط المعماري، بمعادلات وأسعار قابلة للتعديل وجدول قابل للتنزيل.", icon: Calculator },
        { href: "/contracts", label: "العقود الهندسية", text: "مواصفات عقد مقاولة بصيغة عراقية، بالبنود والمبالغ والدفعات، وملف PDF.", icon: FileSignature },
      ]}
      audience={[
        { icon: HardHat, title: "المهندسون", text: "الآن: حصر الكميات والعقود الهندسية. لاحقاً: قوالب وجداول للعمل اليومي." },
        { icon: Store, title: "أصحاب المشاريع", text: "الآن: تقدير الكميات وصياغة العقد. لاحقاً: أدلة مواد ونصائح تنفيذية." },
        { icon: GraduationCap, title: "الطلاب والخريجون", text: "لاحقاً: مصطلحات ومقالات ونماذج تعليمية (غير متاحة بعد)." },
        { icon: BookOpen, title: "الشركات والمكاتب", text: "الآن: العقود الهندسية. لاحقاً: قوائم فحص ونماذج تقارير." },
      ]}
      contents={[
        { title: "موارد مجانية مخططة", items: ["نماذج هندسية ومقالات تعليمية", "مصطلحات هندسية ونصائح تنفيذية", "حاسبات بسيطة وأدلة مواد البناء", "محتوى للطلاب والخريجين"] },
        { title: "منتجات رقمية مدفوعة (مخططة)", items: ["قوالب العقود", "ملفات Excel وجداول الكميات", "نماذج التقارير وقوائم فحص المشاريع", "ملفات CAD وBIM مرخّصة", "قوالب إدارة المشاريع"] },
      ]}
    />
  );
}
