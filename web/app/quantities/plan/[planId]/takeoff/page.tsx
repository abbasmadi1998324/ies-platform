import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import TakeoffWorkbench from "@/components/quantities/TakeoffWorkbench";
import { getCurrentUser } from "@/lib/auth/session";
import { getPlan } from "@/lib/takeoff/plans";

export const metadata: Metadata = { title: "حصر الكميات من المخطط", robots: { index: false, follow: false } };

/** الخطوات 2–4 من حصر الكميات: مراجعة ما استُخرج من المخطط وتصحيحه، المعلومات الأساسية والتسليح، النتائج والتقرير */
export default function TakeoffPage({ params, searchParams }: PageProps<"/quantities/plan/[planId]/takeoff">) {
  return (
    <Suspense fallback={<Loading />}>
      <View params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function View({ params, searchParams }: PageProps<"/quantities/plan/[planId]/takeoff">) {
  const { planId } = await params;
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (!user?.phone) redirect(`/login?next=/quantities/plan/${planId}/takeoff`);
  const plan = await getPlan(user, planId);
  if (!plan) notFound();
  const page = Math.max(1, Math.min(9999, Math.floor(Number(sp.page) || 1)));
  const mpuRaw = Number(sp.mpu);
  const mpu = Number.isFinite(mpuRaw) && mpuRaw > 0 ? mpuRaw : null;
  return (
    <>
      <PageHeader
        title="حصر الكميات من المخطط"
        description={
          <span dir="auto" className="break-all">
            {plan.fileName}
          </span>
        }
        crumbs={[
          { label: "الرئيسية", href: "/" },
          { label: "حصر الكميات", href: "/quantities" },
          { label: "المخطط والمقياس", href: `/quantities/plan/${plan.id}` },
          { label: "الحصر" },
        ]}
      />
      {/* الاعتماد الهندسي للنتائج متاح لغير العملاء (مهندسون ومقدمو خدمة وإدارة) — وسم في التقرير فقط، لا يغيّر صلاحية */}
      <TakeoffWorkbench planId={plan.id} page={page} mpu={mpu} fileName={plan.fileName} canApprove={user.role !== "client"} userName={user.fullName ?? null} />
    </>
  );
}
