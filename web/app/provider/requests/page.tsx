import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import ProviderShell from "@/components/provider/ProviderShell";
import Loading from "@/components/ui/Loading";
import { EmptyState, MODE_LABELS } from "@/components/market/bits";
import { ProposalStatusPill, RequestStatusPill, budgetText } from "@/components/market/requests/RequestViews";
import { loadMyProvider } from "@/lib/market/provider-page";
import { listMatchingRequests, listMyProposals, providerIdentity, requestNumber } from "@/lib/market/requests";
import { fmtDate, fmtIqd } from "@/lib/format";
import { one } from "@/lib/market/params";

export const metadata: Metadata = { title: "الطلبات والعروض", robots: { index: false } };

const TABS = [
  { key: "new", label: "طلبات مطابقة جديدة" },
  { key: "proposals", label: "عروضي" },
];

export default function ProviderRequestsPage({ searchParams }: PageProps<"/provider/requests">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const tab = one(await searchParams, "tab") === "proposals" ? "proposals" : "new";
  const me = await loadMyProvider("/provider/requests");
  const identity = await providerIdentity(me.user);
  const company = me.kind === "company" || me.kind === "new-company";

  return (
    <ProviderShell title="الطلبات والعروض" current="/provider/requests" company={company} description="الطلبات المنشورة التي تطابق خدماتك وموقعك، والعروض التي قدّمتها.">
      {!identity ? (
        <EmptyState title="لا تملك صلاحية على الطلبات">{me.kind === "new-company" ? "أنشئ ملف الشركة أولاً." : "يرى الطلبات في الشركة: المالك والمدير ومسؤول الطلبات ومدير المشاريع."}</EmptyState>
      ) : (
        <div className="space-y-6">
          {!identity.live && (
            <p className="border border-warn/30 bg-warn-soft p-4 text-sm leading-7 text-warn rounded-lg">
              {identity.accepting ? "حسابك لم يُفعَّل بعد؛ تصلك الطلبات بعد مراجعة الإدارة لملفك وتفعيله." : "استقبال الطلبات متوقف في حسابك."} <Link href="/provider" className="font-semibold underline">التفاصيل</Link>
            </p>
          )}
          <nav aria-label="تبويبات" className="flex gap-1 border-b border-line">
            {TABS.map((t) => (
              <Link key={t.key} href={`/provider/requests?tab=${t.key}`} aria-current={tab === t.key ? "page" : undefined} className={`-mb-px border-b-2 px-4 py-2.5 text-sm ${tab === t.key ? "border-ies-gold font-semibold text-charcoal" : "border-transparent text-muted hover:text-charcoal"}`}>
                {t.label}
              </Link>
            ))}
          </nav>
          {tab === "new" ? <Matching identity={identity} userId={me.user.id} /> : <Mine identity={identity} />}
        </div>
      )}
    </ProviderShell>
  );
}

async function Matching({ identity, userId }: { identity: NonNullable<Awaited<ReturnType<typeof providerIdentity>>>; userId: string }) {
  if (!identity.live) return <EmptyState title="لا تظهر الطلبات قبل تفعيل الحساب" />;
  const rows = (await listMatchingRequests(identity, userId)).filter((r) => !r.myProposal);
  if (!rows.length)
    return <EmptyState title="لا توجد طلبات مطابقة حالياً">تظهر هنا الطلبات المنشورة على الخدمات التي أضفتها إلى ملفك{identity.onsite ? " والطلبات الميدانية في محافظتك" : ""}. يصلك إشعار عند نشر طلب جديد.</EmptyState>;
  return (
    <ul className="space-y-3">
      {rows.map(({ request: r, serviceName }) => (
        <li key={r.id} className="ies-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <Link href={`/provider/requests/${r.id}`} className="text-base font-semibold text-charcoal hover:text-gold-ink">
                {r.title}
              </Link>
              <p className="mt-1 text-xs text-muted">
                {serviceName} · {MODE_LABELS[r.deliveryMode] ?? r.deliveryMode}
                {r.governorate ? ` · ${r.governorate}` : ""} · نُشر {fmtDate(r.publishedAt)} · <span dir="ltr">{requestNumber(r.number)}</span>
              </p>
            </div>
            <RequestStatusPill status={r.status} />
          </div>
          <p className="mt-3 line-clamp-2 text-sm leading-7 text-muted">{r.description}</p>
          <p className="mt-2 text-xs text-muted">الميزانية: {budgetText(r.budgetMin, r.budgetMax)} · العروض المقدمة: {r.proposalCount}</p>
        </li>
      ))}
    </ul>
  );
}

async function Mine({ identity }: { identity: NonNullable<Awaited<ReturnType<typeof providerIdentity>>> }) {
  const rows = await listMyProposals(identity);
  if (!rows.length) return <EmptyState title="لم تقدّم عروضاً بعد" />;
  return (
    <div tabIndex={0} role="region" aria-label="جدول عروضي على الطلبات" className="overflow-x-auto ies-card">
      <table className="ies-table-stack w-full md:min-w-[640px] text-sm">
        <thead className="border-b border-line bg-surface text-xs text-muted">
          <tr>
            <th className="px-4 py-3 text-start font-medium">الطلب</th>
            <th className="px-4 py-3 text-start font-medium">عرضي</th>
            <th className="px-4 py-3 text-start font-medium">حالة العرض</th>
            <th className="px-4 py-3 text-start font-medium">حالة الطلب</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map(({ proposal: p, request: r, serviceName }) => (
            <tr key={p.id} className="transition-colors hover:bg-surface/70">
              <td data-label="الطلب" className="px-4 py-3">
                <Link href={`/provider/requests/${r.id}`} className="font-semibold text-charcoal hover:text-gold-ink">
                  {r.title}
                </Link>
                <p className="text-xs text-muted">{serviceName}</p>
              </td>
              <td data-label="عرضي" className="px-4 py-3">
                {fmtIqd(p.price)} · {p.durationDays} يوماً
              </td>
              <td data-label="حالة العرض" className="px-4 py-3">
                <ProposalStatusPill status={p.status} />
              </td>
              <td data-label="حالة الطلب" className="px-4 py-3">
                <RequestStatusPill status={r.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
