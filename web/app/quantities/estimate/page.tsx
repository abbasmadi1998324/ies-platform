import type { Metadata } from "next";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import Estimator from "@/components/takeoff/Estimator";
import { getCurrentUser } from "@/lib/auth/session";
import { getEstimate, loadRates } from "@/lib/takeoff/server";
import { governorates } from "@/lib/data/request-fields";
import { aiConfigured } from "@/lib/takeoff/ai";
import MemberGate from "@/components/auth/MemberGate";

export const metadata: Metadata = {
  title: "حصر كميات بمخططات محدودة",
  description: "لديك المخطط المعماري فقط أو بعض المخططات؟ ارفع المخطط المعماري، وتُستخرج فضاءاته وتُستنتج منها كميات البناء والتشطيبات والكهرباء والصحيات للبيوت السكنية.",
};

export default function EstimatePage({ searchParams }: PageProps<"/quantities/estimate">) {
  return (
    <>
      <PageHeader
        title="حصر كميات بمخططات محدودة"
        description="لديك المخطط المعماري فقط أو عدد قليل من المخططات. المخطط المعماري شرط أساسي: منه تُحدد الفضاءات ووظائفها وأبعادها، وتستنتج المنصة ما ينقص بمكتبة بيانات هندسية ومعدلات مرجعية قابلة للتعديل. كل نتيجة تُبيّن مصدرها."
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "حصر الكميات", href: "/quantities" }, { label: "بمخططات محدودة" }]}
      />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <MemberGate next="/quantities/estimate" tool="حصر الكميات">
            <Loader searchParams={searchParams} />
          </MemberGate>
        </Suspense>
      </div>
    </>
  );
}

async function Loader({ searchParams }: { searchParams: PageProps<"/quantities/estimate">["searchParams"] }) {
  const sp = await searchParams;
  const [rates, user] = await Promise.all([loadRates(), getCurrentUser()]);
  // «تعديل المدخلات»: البدء من تقرير سابق لصاحبه
  const from = typeof sp.from === "string" && user ? await getEstimate(user, sp.from) : null;
  return <Estimator key={from?.id ?? "new"} rates={rates} initial={from?.input ?? null} governorates={governorates.map((g) => g.value)} aiEnabled={aiConfigured()} />;
}
