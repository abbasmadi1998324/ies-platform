import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import { EmptyState } from "@/components/market/bits";
import { RequestStatusPill } from "@/components/market/requests/RequestViews";
import { getCurrentUser } from "@/lib/auth/session";
import { listClientRequests, requestNumber } from "@/lib/market/requests";
import { legacyRequestCount } from "@/lib/requests/queries";
import { fmtDate } from "@/lib/format";
import { btn } from "@/components/ui/controls";

export const metadata: Metadata = { title: "طلباتي", robots: { index: false } };

export default function MyRequestsPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "طلباتي" }]}
        title="طلباتي"
        description="الطلبات التي نشرتها لمقدمي الخدمة والعروض التي وصلتك عليها."
        actions={
          <Link href="/services" className={btn.primary}>
            <Plus aria-hidden className="size-4" /> طلب جديد
          </Link>
        }
      />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <List />
        </Suspense>
      </div>
    </>
  );
}

async function List() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/my-requests");
  const [rows, legacyCount] = await Promise.all([listClientRequests(user.id), legacyRequestCount(user.id)]);
  // طلبات المسار السابق (فريق المنصة) تظهر لأصحابها فقط
  const legacy =
    legacyCount > 0 ? (
      <p className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-charcoal/10 bg-sand/60 p-4 text-sm text-charcoal" data-testid="legacy-requests-link">
        لديك {legacyCount === 1 ? "طلب سابق" : `${legacyCount} طلبات سابقة`} عبر فريق المنصة.
        <Link href="/dashboard" className="font-semibold underline decoration-gold underline-offset-4">
          طلباتي السابقة
        </Link>
      </p>
    ) : null;
  if (!rows.length)
    return (
      <>
        {legacy}
        <EmptyState title="لا توجد طلبات بعد" action={<Link href="/services" className={btn.primary}>اختر خدمة وابدأ الطلب</Link>}>
        اختر الخدمة المطلوبة وصف طلبك، فيصل إلى المهندسين والشركات المطابقين.
      </EmptyState>
      </>
    );
  return (
    <>
    {legacy}
    <div className="overflow-x-auto border border-charcoal/10 bg-white">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-sand text-xs text-muted">
          <tr>
            <th className="px-4 py-3 text-start font-medium">الطلب</th>
            <th className="px-4 py-3 text-start font-medium">الخدمة</th>
            <th className="px-4 py-3 text-start font-medium">الحالة</th>
            <th className="px-4 py-3 text-start font-medium">العروض</th>
            <th className="px-4 py-3 text-start font-medium">التاريخ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-charcoal/10">
          {rows.map(({ request: r, serviceName }) => (
            <tr key={r.id} className="hover:bg-sand/50">
              <td className="px-4 py-3">
                <Link href={`/my-requests/${r.id}`} className="font-semibold text-charcoal hover:text-gold">
                  {r.title}
                </Link>
                <p className="text-xs text-muted" dir="ltr">{requestNumber(r.number)}</p>
              </td>
              <td className="px-4 py-3 text-muted">{serviceName}</td>
              <td className="px-4 py-3">
                <RequestStatusPill status={r.status} />
              </td>
              <td className="px-4 py-3 font-semibold">{r.proposalCount}</td>
              <td className="px-4 py-3 text-muted">{fmtDate(r.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}
