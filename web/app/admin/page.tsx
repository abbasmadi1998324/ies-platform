import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Calculator, Search, Users } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import RequestsTable from "@/components/requests/RequestsTable";
import { requireUser } from "@/lib/auth/session";
import { listRequests, statusCounts } from "@/lib/requests/queries";
import type { RequestStatus } from "@/lib/db/schema";
import { services } from "@/lib/data/services";
import { btn, inputClass } from "@/components/ui/controls";

export const metadata: Metadata = { title: "لوحة الإدارة", robots: { index: false } };

const groups: { key: string; label: string; statuses: RequestStatus[] }[] = [
  { key: "action", label: "بانتظار الإدارة", statuses: ["submitted", "pending_screening", "pending_quote", "assigning", "pending_qa", "ready_for_delivery"] },
  { key: "client", label: "بانتظار العميل", statuses: ["info_required", "pending_client_approval", "delivered"] },
  { key: "work", label: "قيد التنفيذ", statuses: ["in_progress", "revision_requested"] },
  { key: "closed", label: "مغلقة", statuses: ["completed", "cancelled"] },
  { key: "all", label: "الكل", statuses: [] },
];

export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return (
    <>
      <PageHeader
        title="لوحة الإدارة"
        description="فرز الطلبات وإرسال عروض الأسعار وتعيين المهندسين ومراجعة الجودة والتسليم."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/takeoff-rates" className={btn.outline}>
              <Calculator aria-hidden className="size-4" /> مكتبة حصر الكميات والبيانات الهندسية
            </Link>
            <Link href="/admin/users" className={btn.outline}>
              <Users aria-hidden className="size-4" /> المستخدمون والصلاحيات
            </Link>
            <Link href="/admin/providers" className={btn.outline}>
              <Users aria-hidden className="size-4" /> مقدمو الخدمة
            </Link>
            <Link href="/admin/market-requests" className={btn.outline}>
              <Users aria-hidden className="size-4" /> طلبات السوق
            </Link>
            <Link href="/admin/disputes" className={btn.outline}>
              <Users aria-hidden className="size-4" /> النزاعات والشكاوى
            </Link>
            <Link href="/admin/settings" className={btn.outline}>
              <Calculator aria-hidden className="size-4" /> إعدادات السوق
            </Link>
          </div>
        }
      />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <AdminRequests searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function AdminRequests({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  await requireUser(["admin"], "/admin");
  const sp = await searchParams;
  const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");
  const groupKey = groups.some((g) => g.key === str(sp.g)) ? str(sp.g) : "action";
  const service = services.some((s) => s.slug === str(sp.service)) ? str(sp.service) : "";
  const q = str(sp.q).slice(0, 60);
  const group = groups.find((g) => g.key === groupKey)!;

  const [rows, counts] = await Promise.all([listRequests({ statuses: group.statuses, service: service || undefined, q: q || undefined }), statusCounts()]);
  const countOf = (g: (typeof groups)[number]) =>
    g.statuses.length ? g.statuses.reduce((s, st) => s + (counts[st] ?? 0), 0) : Object.entries(counts).reduce((s, [k, v]) => (k === "draft" ? s : s + (v ?? 0)), 0);

  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ g: groupKey, ...(service ? { service } : {}), ...(q ? { q } : {}), ...patch });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `/admin?${p}`;
  };

  return (
    <div>
      <nav aria-label="تصفية حسب المرحلة" className="flex gap-1 overflow-x-auto border-b border-charcoal/10">
        {groups.map((g) => (
          <Link
            key={g.key}
            href={qs({ g: g.key })}
            aria-current={g.key === groupKey ? "page" : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm ${
              g.key === groupKey ? "border-gold font-semibold text-charcoal" : "border-transparent text-muted hover:text-charcoal"
            }`}
          >
            {g.label} <span className="ms-1 text-xs text-gray">{countOf(g)}</span>
          </Link>
        ))}
      </nav>

      <form action="/admin" className="mt-6 flex flex-col gap-3 sm:flex-row">
        <input type="hidden" name="g" value={groupKey} />
        <label htmlFor="q" className="sr-only">
          بحث
        </label>
        <input id="q" name="q" defaultValue={q} placeholder="رقم الطلب أو العنوان أو اسم العميل أو الهاتف" className={`${inputClass()} sm:max-w-sm`} />
        <label htmlFor="service" className="sr-only">
          الخدمة
        </label>
        <select id="service" name="service" defaultValue={service} className={`${inputClass()} sm:max-w-xs`}>
          <option value="">كل الخدمات</option>
          {services.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.title}
            </option>
          ))}
        </select>
        <button className={btn.dark}>
          <Search aria-hidden className="size-4" /> بحث
        </button>
      </form>

      <div className="mt-6">
        <RequestsTable rows={rows} viewer="admin" empty="لا توجد طلبات مطابقة." />
      </div>
    </div>
  );
}
