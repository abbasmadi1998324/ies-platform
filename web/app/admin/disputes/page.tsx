import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import AdminNav from "@/components/admin/AdminNav";
import Loading from "@/components/ui/Loading";
import { EmptyState } from "@/components/market/bits";
import { RequestStatusPill } from "@/components/market/requests/RequestViews";
import { requireUser } from "@/lib/auth/session";
import { DISPUTE_CATEGORIES, DISPUTE_KIND_LABELS, DISPUTE_STATUS_LABELS, disputeNumber, listDisputes, type Dispute } from "@/lib/market/completion";
import { requestNumber } from "@/lib/market/requests";
import { SIDE_NAMES } from "@/lib/market/workspace";
import { fmtDateTime } from "@/lib/format";
import { one } from "@/lib/market/params";

export const metadata: Metadata = { title: "النزاعات والشكاوى | لوحة الإدارة", robots: { index: false } };

export default function AdminDisputes({ searchParams }: PageProps<"/admin/disputes">) {
  return (
    <>
      <PageHeader
        title="النزاعات والشكاوى"
        crumbs={[{ label: "لوحة الإدارة", href: "/admin" }, { label: "النزاعات والشكاوى" }]}
        description="بيانات وصفية فقط. محتوى مساحة العمل والأدلة لا يُعرض إلا بعد تسجيل سبب الاطلاع داخل النزاع."
      />
      <AdminNav current="/admin/disputes" />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <Content searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser(["admin"], "/admin/disputes");
  const raw = one(await searchParams, "status");
  const status = raw && raw in DISPUTE_STATUS_LABELS ? (raw as Dispute["status"]) : undefined;
  const rows = await listDisputes(status);
  return (
    <div className="space-y-6">
      <nav aria-label="تصفية حسب الحالة" className="flex flex-wrap gap-2 text-sm">
        <Link href="/admin/disputes" className={`border px-3 py-1.5 ${!status ? "border-gold bg-gold/10" : "border-charcoal/15"}`}>
          الكل
        </Link>
        {Object.entries(DISPUTE_STATUS_LABELS).map(([k, label]) => (
          <Link key={k} href={`/admin/disputes?status=${k}`} className={`border px-3 py-1.5 ${status === k ? "border-gold bg-gold/10" : "border-charcoal/15"}`}>
            {label}
          </Link>
        ))}
      </nav>
      {!rows.length ? (
        <EmptyState title="لا توجد نزاعات أو شكاوى" />
      ) : (
        <ul className="divide-y divide-charcoal/10 border border-charcoal/10 bg-white" data-testid="disputes-list">
          {rows.map(({ d, requestNumber: n, requestStatus }) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 p-4 text-sm" data-dispute-id={d.id}>
              <Link href={`/admin/disputes/${d.id}`} className="font-semibold text-charcoal hover:text-gold-ink">
                <span dir="ltr">{disputeNumber(d.number)}</span> · {DISPUTE_KIND_LABELS[d.kind]} · {DISPUTE_CATEGORIES[d.category] ?? d.category}
              </Link>
              <span className="border border-charcoal/15 px-2 py-0.5 text-xs">{DISPUTE_STATUS_LABELS[d.status]}</span>
              <RequestStatusPill status={requestStatus} />
              <span className="text-xs text-muted">
                الطلب <span dir="ltr">{requestNumber(n)}</span> · فتحه {SIDE_NAMES[d.openedSide]} · {fmtDateTime(d.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
