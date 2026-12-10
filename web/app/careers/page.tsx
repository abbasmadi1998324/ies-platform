import type { Metadata } from "next";
import { Building2, GraduationCap, HardHat, Hammer } from "lucide-react";
import SectorLanding from "@/components/sectors/SectorLanding";

// القسم غير مطلق: لا فهرسة حتى يحتوي فرصاً حقيقية
export const metadata: Metadata = {
  title: "الوظائف والتدريب — قريباً",
  description: "وظائف هندسية وفرص لحديثي التخرج وتدريب لطلاب الهندسة في العراق. القسم قيد الإعداد.",
  alternates: { canonical: "/careers" },
  robots: { index: false, follow: true },
};

export default function CareersPage() {
  return (
    <SectorLanding
      sectorKey="careers"
      headline="فرص العمل والتدريب في قطاع الهندسة والبناء"
      intro="وظائف في الشركات والمكاتب الهندسية، وفرص لحديثي التخرج، وتدريب صيفي لطلاب الهندسة، مع ملف CV وPortfolio مرتبط بحسابك وملفك المهني."
      audience={[
        { icon: HardHat, title: "المهندسون", text: "وظائف بحسب التخصص والخبرة والمحافظة." },
        { icon: GraduationCap, title: "الخريجون والطلاب", text: "فرص أولى وتدريب صيفي وبرامج تدريب عملي." },
        { icon: Building2, title: "الشركات والمكاتب", text: "إعلان الفرص من صفحة الشركة واستقبال الطلبات." },
        { icon: Hammer, title: "المقاولون والفنيون", text: "فرص عمل في التنفيذ والمواقع." },
      ]}
      contents={[
        { title: "الفرص", items: ["وظائف هندسية", "فرص لحديثي التخرج", "تدريب وتدريب صيفي لطلاب الهندسة", "فرص للمقاولين والفنيين"] },
        { title: "ملفك المهني", items: ["ملف CV", "Portfolio بالأعمال", "ربطه بملفك في السوق الهندسي"] },
        { title: "الجهات المعلنة", items: ["صفحات الشركات والمكاتب الموثّقة", "تمييز الفرص الجديدة والمنتهية"] },
      ]}
      spec={{
        title: "ما ستعرضه كل وظيفة",
        description: "صفحة لكل فرصة. التقديم وإدارة الطلبات يتطلبان تطويراً خلفياً مستقلاً، ولن تظهر أي وظيفة قابلة للتقديم قبل اكتماله.",
        fields: ["المسمى الوظيفي", "الشركة المعلنة", "التخصص المطلوب", "موقع العمل", "سنوات الخبرة", "نوع الدوام", "الراتب إن كان معلناً", "آخر موعد للتقديم", "طريقة التقديم", "جديدة أو منتهية"],
      }}
    />
  );
}
