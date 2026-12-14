import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import RequestsTable from "@/components/requests/RequestsTable";
import { homeFor, requireUser } from "@/lib/auth/session";
import { listRequests } from "@/lib/requests/queries";
import { awaitingRole, finalStatuses } from "@/lib/requests/status";
import { btn } from "@/components/ui/controls";

export const metadata: Metadata = { title: "طلباتي السابقة (عبر فريق المنصة)", robots: { index: false } };

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="طلباتي السابقة (عبر فريق المنصة)"
        description="طلباتك في المسار السابق الذي ينفّذه فريق المنصة: تابع حالتها وعروض الأسعار والمخرجات. النقطة الذهبية تعني أن الطلب بانتظار إجراء منك. الطلبات الجديدة تُقدَّم من سوق الخدمات الهندسية."
        crumbs={[{ label: "طلباتي", href: "/my-requests" }, { label: "الطلبات السابقة" }]}
        actions={
          <>
            <Link href="/services" className={btn.primary}>
              <Plus aria-hidden className="size-4" /> طلب خدمة جديدة
            </Link>
            <Link href="/my-requests" className={btn.outline}>
              طلباتي
            </Link>
            <Link href="/contracts" className={btn.outline}>
              عقودي
            </Link>
          </>
        }
      />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <ClientRequests />
        </Suspense>
      </div>
    </>
  );
}

async function ClientRequests() {
  const user = await requireUser(undefined, "/dashboard");
  if (user.role !== "client") redirect(homeFor(user.role, user.accountType));
  if (!user.fullName) redirect("/welcome?next=/dashboard");
  const rows = await listRequests({ clientId: user.id, includeDrafts: true });

  const needsMe = rows.filter((r) => awaitingRole(r.status) === "client");
  const active = rows.filter((r) => awaitingRole(r.status) !== "client" && !finalStatuses.includes(r.status));
  const closed = rows.filter((r) => finalStatuses.includes(r.status));

  // هذه الصفحة لطلبات المسار السابق (فريق المنصة) فقط؛ من لا طلبات سابقة له يذهب إلى صفحته الرئيسية في السوق
  if (!rows.length) redirect(homeFor(user.role, user.accountType));

  return (
    <div className="space-y-10">
      {needsMe.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-primary">بانتظار إجراء منك ({needsMe.length})</h2>
          <RequestsTable rows={needsMe} viewer="client" empty="" />
        </section>
      )}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-primary">قيد المعالجة ({active.length})</h2>
        <RequestsTable rows={active} viewer="client" empty="لا توجد طلبات قيد المعالجة." />
      </section>
      {closed.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-primary">المغلقة ({closed.length})</h2>
          <RequestsTable rows={closed} viewer="client" empty="" />
        </section>
      )}
    </div>
  );
}
