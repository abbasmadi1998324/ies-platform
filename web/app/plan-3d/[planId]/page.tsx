import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import Plan3DViewer from "@/components/plan3d/Plan3DViewer";
import { getCurrentUser } from "@/lib/auth/session";
import { getPlan } from "@/lib/takeoff/plans";

export const metadata: Metadata = { title: "المخطط ثلاثي الأبعاد", robots: { index: false, follow: false } };

/** عرض مخطط مرفوع كنموذج ثلاثي الأبعاد — لصاحب المخطط (زائر بحساب ضيف أو مستخدم) وللإدارة، بنفس صلاحيات getPlan */
export default function Plan3DViewPage({ params, searchParams }: PageProps<"/plan-3d/[planId]">) {
  return (
    <Suspense fallback={<Loading />}>
      <View params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function View({ params, searchParams }: PageProps<"/plan-3d/[planId]">) {
  const { planId } = await params;
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (!user?.phone) redirect("/plan-3d");
  const plan = await getPlan(user, planId);
  if (!plan) notFound();
  const page = Math.max(1, Math.min(9999, Math.floor(Number(sp.page) || 1)));
  return (
    <>
      <PageHeader
        title="المخطط ثلاثي الأبعاد"
        description={
          <span dir="auto" className="break-all">
            {plan.fileName}
          </span>
        }
        crumbs={[
          { label: "الرئيسية", href: "/" },
          { label: "المخطط ثلاثي الأبعاد", href: "/plan-3d" },
          { label: "العرض" },
        ]}
      />
      <Plan3DViewer planId={plan.id} fileName={plan.fileName} page={page} />
    </>
  );
}
