import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { count, desc, eq } from "drizzle-orm";
import PageHeader from "@/components/ui/PageHeader";
import AdminNav from "@/components/admin/AdminNav";
import Loading from "@/components/ui/Loading";
import { EmptyState } from "@/components/market/bits";
import { AdminRequestReview } from "@/components/market/requests/RequestControls";
import { RequestStatusPill } from "@/components/market/requests/RequestViews";
import { requireUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { CANCELLABLE_STATUSES, REQUEST_STATUS_LABELS, requestNumber, type RequestStatus } from "@/lib/market/requests";
import { fmtDate } from "@/lib/format";
import { one } from "@/lib/market/params";

export const metadata: Metadata = { title: "طلبات السوق | لوحة الإدارة", robots: { index: false } };

export default function AdminMarketRequests({ searchParams }: PageProps<"/admin/market-requests">) {
  return (
    <>
      <PageHeader title="طلبات السوق" crumbs={[{ label: "لوحة الإدارة", href: "/admin" }, { label: "طلبات السوق" }]} description="كل الطلبات المنشورة عبر السوق وحالاتها. المراجعة الأولية تُفعَّل من الإعدادات." />
      <AdminNav current="/admin/market-requests" />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <Content searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser(["admin"], "/admin/market-requests");
  const raw = one(await searchParams, "status");
  const status = raw && raw in REQUEST_STATUS_LABELS ? (raw as RequestStatus) : undefined;
  const db = await getDb();
  const R = schema.marketRequests;
  const counts = await db.select({ status: R.status, n: count() }).from(R).groupBy(R.status);
  const rows = await db
    .select({ r: R, service: schema.services.name, client: schema.users.fullName })
    .from(R)
    .innerJoin(schema.services, eq(schema.services.id, R.serviceId))
    .innerJoin(schema.users, eq(schema.users.id, R.clientId))
    .where(status ? eq(R.status, status) : undefined)
    .orderBy(desc(R.createdAt))
    .limit(200);
  return (
    <div className="space-y-6">
      <nav aria-label="تصفية حسب الحالة" className="flex flex-wrap gap-2 text-sm">
        <Link href="/admin/market-requests" className={`border px-3 py-1.5 ${!status ? "border-gold bg-gold/10" : "border-charcoal/15"}`}>
          الكل ({counts.reduce((a, c) => a + Number(c.n), 0)})
        </Link>
        {counts.map((c) => (
          <Link key={c.status} href={`/admin/market-requests?status=${c.status}`} className={`border px-3 py-1.5 ${status === c.status ? "border-gold bg-gold/10" : "border-charcoal/15"}`}>
            {REQUEST_STATUS_LABELS[c.status]} ({Number(c.n)})
          </Link>
        ))}
      </nav>
      {!rows.length ? (
        <EmptyState title="لا توجد طلبات" />
      ) : (
        <ul className="divide-y divide-charcoal/10 border border-charcoal/10 bg-white">
          {rows.map(({ r, service, client }) => (
            <li key={r.id} className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <Link href={`/my-requests/${r.id}`} className="font-semibold text-charcoal hover:text-gold-ink">
                  {r.title}
                </Link>
                <RequestStatusPill status={r.status} />
                <span className="text-xs text-muted">
                  <span dir="ltr">{requestNumber(r.number)}</span> · {service} · {client ?? "ضيف"} · {fmtDate(r.createdAt)} · {r.proposalCount} عروض
                </span>
              </div>
              {r.status !== "draft" && CANCELLABLE_STATUSES.includes(r.status) && <AdminRequestReview requestId={r.id} canPublish={r.status === "pending_review"} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
