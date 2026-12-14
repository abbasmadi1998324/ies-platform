import type { Metadata } from "next";
import PageHeader from "@/components/ui/PageHeader";
import PlanDemo from "@/components/quantities/PlanDemo";

export const metadata: Metadata = { title: "تجربة محرك حساب الكميات من المخطط", robots: { index: false, follow: false } };

/** صفحة تجريبية للمرحلة 0 فقط (غير مربوطة بأي قائمة): نموذج ثابت + محرك الحساب + تعديل فوري */
export default function PlanDemoPage() {
  return (
    <>
      <PageHeader
        title="حساب الكميات من المخطط — تجربة المحرك"
        description="صفحة تجريبية داخلية: نموذج بيت مفترض 10 × 8 م (ليس مشروعاً حقيقياً). عدّل أي قيمة وستُعاد الحسابات فوراً مع المعادلات ومصدر كل رقم."
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "حصر الكميات", href: "/quantities" }, { label: "تجربة المحرك" }]}
      />
      <PlanDemo />
    </>
  );
}
