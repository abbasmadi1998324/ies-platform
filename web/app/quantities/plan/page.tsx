import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { desc, eq } from "drizzle-orm";
import PageHeader from "@/components/ui/PageHeader";
import PlanUpload from "@/components/quantities/PlanUpload";
import { getCurrentUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { MAX_PLANS_PER_DAY, PLAN_MAX_MB } from "@/lib/takeoff/plans";

export const metadata: Metadata = { title: "حساب الكميات من المخطط", robots: { index: false, follow: false } };

/** المرحلة 1: رفع المخطط وقراءته ومعايرته. (الخدمة غير مربوطة بالقوائم حتى تكتمل مراحلها) */
export default function PlanTakeoffPage() {
  return (
    <>
      <PageHeader
        title="حساب الكميات من المخطط"
        description="ارفع المخطط المعماري (PDF أو DWG أو DXF) لتعرضه وتتحقق من مقياسه. هذه المرحلة الأولى من الخدمة: القراءة والعرض والمعايرة."
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "حصر الكميات", href: "/quantities" }, { label: "حساب الكميات من المخطط" }]}
      />
      <div className="mx-auto max-w-3xl space-y-8 px-5 py-8 sm:px-6">
        <PlanUpload maxMb={PLAN_MAX_MB} perDay={MAX_PLANS_PER_DAY} />
        <Suspense fallback={null}>
          <RecentPlans />
        </Suspense>
      </div>
    </>
  );
}

async function RecentPlans() {
  const user = await getCurrentUser();
  if (!user) return null;
  const recent = await (await getDb())
    .select({ id: schema.takeoffPlans.id, fileName: schema.takeoffPlans.fileName, createdAt: schema.takeoffPlans.createdAt })
    .from(schema.takeoffPlans)
    .where(eq(schema.takeoffPlans.ownerId, user.id))
    .orderBy(desc(schema.takeoffPlans.createdAt))
    .limit(10);
  if (!recent.length) return null;
  return (
    <section aria-labelledby="recent-title">
      <h2 id="recent-title" className="mb-3 text-base font-semibold text-primary">
        مخططاتك الأخيرة
      </h2>
      <ul className="ies-card divide-y divide-line">
        {recent.map((p) => (
          <li key={p.id}>
            <Link href={`/quantities/plan/${p.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-sand">
              <span className="break-all text-sm font-semibold text-charcoal" dir="auto">
                {p.fileName}
              </span>
              <span className="text-xs text-muted">{fmtDateTime(p.createdAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
