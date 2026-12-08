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
import { services } from "@/lib/data/services";
import { btn } from "@/components/ui/controls";

export const metadata: Metadata = { title: "طلباتي", robots: { index: false } };

export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="طلباتي"
        description="تابع حالة طلباتك وعروض الأسعار والمخرجات. النقطة الذهبية تعني أن الطلب بانتظار إجراء منك."
        actions={
          <>
            <Link href="/services" className={btn.primary}>
              <Plus aria-hidden className="size-4" /> طلب خدمة جديدة
            </Link>
            <Link href="/my-requests" className={btn.outline}>
              طلباتي في السوق (العروض)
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
  if (user.role !== "client") redirect(homeFor(user.role));
  if (!user.fullName) redirect("/welcome?next=/dashboard");
  const rows = await listRequests({ clientId: user.id, includeDrafts: true });

  const needsMe = rows.filter((r) => awaitingRole(r.status) === "client");
  const active = rows.filter((r) => awaitingRole(r.status) !== "client" && !finalStatuses.includes(r.status));
  const closed = rows.filter((r) => finalStatuses.includes(r.status));

  if (!rows.length) {
    return (
      <div className="border border-charcoal/10 bg-white p-8 md:p-12">
        <h2 className="text-lg font-bold text-charcoal">مرحباً {user.fullName}، لا توجد طلبات بعد.</h2>
        <p className="mt-2 text-sm leading-7 text-muted">اختر الخدمة التي تحتاجها لتبدأ. تُحفظ المسودة تلقائياً ويمكنك إكمالها لاحقاً.</p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {services.map((s) => (
            <Link key={s.slug} href={`/requests/new/${s.slug}`} className="flex items-center justify-between border border-charcoal/10 p-4 text-sm font-semibold text-charcoal hover:border-gold">
              {s.title}
              <span className="text-xs font-normal text-muted">ابدأ الطلب</span>
            </Link>
          ))}
        </div>
        <p className="mt-6 text-xs text-muted">
          لمعرفة تفاصيل كل خدمة راجع{" "}
          <Link href="/services" className="underline decoration-gold underline-offset-4">
            صفحة الخدمات
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {needsMe.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-bold text-charcoal">بانتظار إجراء منك ({needsMe.length})</h2>
          <RequestsTable rows={needsMe} viewer="client" empty="" />
        </section>
      )}
      <section>
        <h2 className="mb-3 text-sm font-bold text-charcoal">قيد المعالجة ({active.length})</h2>
        <RequestsTable rows={active} viewer="client" empty="لا توجد طلبات قيد المعالجة." />
      </section>
      {closed.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-bold text-charcoal">المغلقة ({closed.length})</h2>
          <RequestsTable rows={closed} viewer="client" empty="" />
        </section>
      )}
    </div>
  );
}
