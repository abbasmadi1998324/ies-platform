import type { Metadata } from "next";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import CostWizard from "@/components/cost/CostWizard";
import { loadCostRates } from "@/lib/cost/server";
import MemberGate from "@/components/auth/MemberGate";

export const metadata: Metadata = {
  title: "حاسبة كلفة البناء في العراق 2026 — كم يكلف بناء بيتك؟",
  description:
    "احسب كلفة بناء بيتك بالدينار العراقي خلال دقيقة: هيكل، تشطيب، أو تسليم مفتاح، حسب المحافظة والمساحة وعدد الطوابق ومستوى التشطيب، مع تفصيل المراحل ومدة التنفيذ وتقرير PDF مجاني.",
  alternates: { canonical: "/tools/cost" },
};

/** حاسبة كلفة البناء — صفحتها مفتوحة، والأداة نفسها للأعضاء المسجّلين. الأسعار من الإدارة (أو الافتراضي) تُقرأ وقت الطلب */
export default function CostPage() {
  return (
    <>
      <PageHeader
        title="كم تكلف بنايتك؟"
        description="جاوب على أسئلة بسيطة واعرف الكلفة التقديرية لبناء بيتك، وتوزيعها على المراحل، ومدة التنفيذ — مجاناً للأعضاء."
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الأدوات الهندسية", href: "/tools" }, { label: "حاسبة كلفة البناء" }]}
      />
      <Suspense fallback={<Loading />}>
        <MemberGate next="/tools/cost" tool="حاسبة كلفة البناء">
          <View />
        </MemberGate>
      </Suspense>
    </>
  );
}

async function View() {
  const rates = await loadCostRates();
  const contract = (t: string) => `/contracts/new?kind=house&type=${t}`;
  return <CostWizard rates={rates} contractHref={{ structure: contract("structure"), finishes: contract("finishes"), turnkey: contract("turnkey") }} />;
}
