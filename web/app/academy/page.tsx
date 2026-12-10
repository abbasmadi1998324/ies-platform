import type { Metadata } from "next";
import { BookOpen, GraduationCap, HardHat, TrendingUp } from "lucide-react";
import SectorLanding from "@/components/sectors/SectorLanding";

// القسم غير مطلق: لا فهرسة حتى يحتوي دورات حقيقية
export const metadata: Metadata = {
  title: "الأكاديمية — قريباً",
  description: "أكاديمية IES: دورات وورش هندسية وبرامج تأهيل حديثي التخرج وطلاب الهندسة. القسم قيد الإعداد.",
  alternates: { canonical: "/academy" },
  robots: { index: false, follow: true },
};

export default function AcademyPage() {
  return (
    <SectorLanding
      sectorKey="academy"
      headline="تعلّم هندسي عملي، من الكلية حتى الموقع"
      intro="دورات وورش وبرامج تطوير مهني للمهندسين وحديثي التخرج وطلاب الهندسة، مرتبطة بأدوات المنصة وسوقها وبالحساب نفسه."
      audience={[
        { icon: HardHat, title: "المهندسون العاملون", text: "تطوير المهارات في البرامج الهندسية والتنفيذ وإدارة المشاريع." },
        { icon: GraduationCap, title: "حديثو التخرج", text: "برامج تأهيل تربط ما درسته بما يطلبه سوق العمل." },
        { icon: BookOpen, title: "طلاب كليات الهندسة", text: "مهارات عملية وبرامج هندسية قبل التخرج." },
        { icon: TrendingUp, title: "الراغبون بالتطوير", text: "مسارات قصيرة لموضوعات محددة كحصر الكميات والعقود." },
      ]}
      contents={[
        { title: "البرامج الهندسية", items: ["AutoCAD", "Revit وBIM", "ETABS والتحليل الإنشائي", "برامج أخرى حسب الطلب"] },
        { title: "التصميم والتنفيذ وإدارة المشاريع", items: ["التصميم المعماري والإنشائي", "التنفيذ والإشراف في الموقع", "إدارة المشاريع والجداول الزمنية", "حصر الكميات والعقود"] },
        { title: "التدريب والفعاليات", items: ["ورش تدريبية مباشرة", "تدريب عملي", "برامج تأهيل الخريجين", "محاضرات وفعاليات هندسية"] },
      ]}
      spec={{
        title: "ما ستعرضه كل دورة",
        description: "بطاقة لكل دورة وصفحة تفصيلية. التسجيل والدفع والتشغيل تتطلب تطويراً خلفياً مستقلاً بموافقة منفصلة.",
        fields: ["صورة الدورة واسمها", "اسم المدرب", "وصف مختصر", "المستوى", "المدة", "مسجلة أو مباشرة", "السعر", "حالة التسجيل"],
      }}
    />
  );
}
