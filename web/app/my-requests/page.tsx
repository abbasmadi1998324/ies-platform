import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import AccountTabs from "@/components/account/AccountTabs";
import Loading from "@/components/ui/Loading";
import { EmptyState } from "@/components/market/bits";
import { RequestStatusPill } from "@/components/market/requests/RequestViews";
import { getCurrentUser } from "@/lib/auth/session";
import { OPEN_STATUSES, listClientRequests, requestNumber, type RequestStatus } from "@/lib/market/requests";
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
      <AccountTabs current="home" />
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
      <p className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 p-4 text-sm text-charcoal" data-testid="legacy-requests-link">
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
    <div tabIndex={0} role="region" aria-label="جدول طلباتي" className="overflow-x-auto ies-card">
      <table className="ies-table-stack w-full md:min-w-[720px] text-sm">
        <thead className="border-b border-line bg-surface text-xs text-muted">
          <tr>
            <th className="px-4 py-3 text-start font-medium">الطلب</th>
            <th className="px-4 py-3 text-start font-medium">الخدمة</th>
            <th className="px-4 py-3 text-start font-medium">الحالة</th>
            <th className="px-4 py-3 text-start font-medium">العروض</th>
            <th className="px-4 py-3 text-start font-medium">التاريخ</th>
            <th className="px-4 py-3 text-start font-medium">الخطوة التالية</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map(({ request: r, serviceName }) => (
            <tr key={r.id} className="transition-colors hover:bg-surface/70">
              <td data-label="الطلب" className="px-4 py-3">
                <Link href={`/my-requests/${r.id}`} className="font-semibold text-charcoal hover:text-gold-ink">
                  {r.title}
                </Link>
                <p className="text-xs text-muted" dir="ltr">{requestNumber(r.number)}</p>
              </td>
              <td data-label="الخدمة" className="px-4 py-3 text-muted">{serviceName}</td>
              <td data-label="الحالة" className="px-4 py-3">
                <RequestStatusPill status={r.status} />
              </td>
              <td data-label="العروض" className="px-4 py-3 font-semibold">{r.proposalCount}</td>
              <td data-label="التاريخ" className="px-4 py-3 text-muted">{fmtDate(r.createdAt)}</td>
              <td data-label="الخطوة التالية" className="px-4 py-3">
                <NextStep id={r.id} status={r.status} proposals={r.proposalCount} accepted={!!r.acceptedProposalId} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

const AGREEMENT_STAGE: RequestStatus[] = ["awaiting_agreement", "awaiting_client_approval", "awaiting_provider_approval"];
const WORK_STAGE: RequestStatus[] = ["awaiting_payment", "paid", "in_progress", "awaiting_client_review", "revision_requested", "delivered", "disputed", "completed"];

/** دليل عرض فقط: يشتق الخطوة التالية من حالة الطلب وعدد العروض المحمّلين أصلاً (بلا استعلامات جديدة)؛ الروابط هي المسارات القائمة نفسها */
function NextStep({ id, status, proposals, accepted }: { id: string; status: RequestStatus; proposals: number; accepted: boolean }) {
  const link = (href: string, label: string) => (
    <Link href={href} className="whitespace-nowrap font-semibold text-gold-ink underline decoration-gold/50 underline-offset-4 hover:text-charcoal">
      {label}
    </Link>
  );
  const text = (label: string) => <span className="whitespace-nowrap text-xs text-muted">{label}</span>;
  const base = `/my-requests/${id}`;
  if (status === "draft") return link(base, "أكمل المسودة وأرسلها");
  if (status === "pending_review") return text("بانتظار مراجعة المنصة");
  if (status === "cancelled") return text("—");
  if (accepted && AGREEMENT_STAGE.includes(status)) return link(`${base}/agreement`, "راجع الاتفاق");
  if (accepted && status === "awaiting_client_review") return link(`${base}/workspace`, "راجع التسليم");
  if (accepted && WORK_STAGE.includes(status)) return link(`${base}/workspace`, "مساحة العمل");
  if (OPEN_STATUSES.includes(status) || status === "awaiting_selection")
    return proposals > 0 ? link(`${base}#props-h`, proposals >= 2 ? "قارن العروض واختر" : "راجع العرض") : text("بانتظار العروض");
  return link(base, "التفاصيل");
}
