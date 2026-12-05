import type { Metadata } from "next";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import RequestsTable from "@/components/requests/RequestsTable";
import { requireUser } from "@/lib/auth/session";
import { listRequests } from "@/lib/requests/queries";
import { finalStatuses } from "@/lib/requests/status";

export const metadata: Metadata = { title: "مهامي | الحلول الهندسية", robots: { index: false } };

export default function EngineerPage() {
  return (
    <>
      <PageHeader title="مهامي" description="الطلبات المسندة إليك. أدخل المخرجات وقدّمها لمراجعة الجودة قبل موعد التسليم." />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <EngineerRequests />
        </Suspense>
      </div>
    </>
  );
}

async function EngineerRequests() {
  const user = await requireUser(["engineer"], "/engineer");
  const rows = await listRequests({ engineerId: user.id });
  const working = rows.filter((r) => ["in_progress", "revision_requested"].includes(r.status));
  const waiting = rows.filter((r) => !working.includes(r) && !finalStatuses.includes(r.status));
  const closed = rows.filter((r) => finalStatuses.includes(r.status));

  return (
    <div className="space-y-10">
      <section>
        <h2 className="mb-3 text-sm font-bold text-charcoal">قيد العمل ({working.length})</h2>
        <RequestsTable rows={working} viewer="engineer" empty="لا توجد مهام قيد العمل حالياً." />
      </section>
      <section>
        <h2 className="mb-3 text-sm font-bold text-charcoal">بانتظار الجودة أو التسليم ({waiting.length})</h2>
        <RequestsTable rows={waiting} viewer="engineer" empty="لا شيء هنا." />
      </section>
      {closed.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-bold text-charcoal">المنجزة ({closed.length})</h2>
          <RequestsTable rows={closed} viewer="engineer" empty="" />
        </section>
      )}
    </div>
  );
}
