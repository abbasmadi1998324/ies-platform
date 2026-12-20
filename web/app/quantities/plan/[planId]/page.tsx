import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import PlanViewer from "@/components/quantities/PlanViewer";
import { getCurrentUser } from "@/lib/auth/session";
import { getPlan } from "@/lib/takeoff/plans";

export const metadata: Metadata = { title: "عرض المخطط ومعايرته", robots: { index: false, follow: false } };

export default function PlanViewPage({ params }: PageProps<"/quantities/plan/[planId]">) {
  return (
    <Suspense fallback={<Loading />}>
      <View params={params} />
    </Suspense>
  );
}

async function View({ params }: { params: PageProps<"/quantities/plan/[planId]">["params"] }) {
  const { planId } = await params;
  const user = await getCurrentUser();
  if (!user?.phone) redirect(`/login?next=/quantities/plan/${planId}`);
  const plan = await getPlan(user, planId);
  if (!plan) notFound();
  return (
    <>
      <PageHeader
        title="عرض المخطط ومعايرته"
        description={
          <span dir="auto" className="break-all">
            {plan.fileName}
          </span>
        }
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "حساب الكميات من المخطط", href: "/quantities/plan" }, { label: "عرض المخطط" }]}
      />
      <PlanViewer planId={plan.id} />
    </>
  );
}
