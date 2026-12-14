import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import { VerifiedBadge } from "@/components/market/bits";
import { ProposalDecision, ProposalMessageForm } from "@/components/market/requests/RequestControls";
import { ProposalStatusPill, Section, TermsView, Thread } from "@/components/market/requests/RequestViews";
import CommissionNote from "@/components/market/CommissionNote";
import { getCurrentUser } from "@/lib/auth/session";
import { getRequestRow, proposalsForRequest, proposalThread, proposalVersions, requestNumber, SELECTABLE_STATUSES } from "@/lib/market/requests";
import { fmtDateTime, fmtIqd } from "@/lib/format";

export const metadata: Metadata = { title: "تفاصيل العرض", robots: { index: false } };

export default function ProposalPage({ params }: PageProps<"/my-requests/[id]/proposals/[pid]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  const user = await getCurrentUser();
  if (!user?.phone) redirect(`/login?next=/my-requests/${id}/proposals/${pid}`);
  const row = await getRequestRow(id);
  if (!row || row.request.clientId !== user.id) notFound();
  const r = row.request;
  const p = (await proposalsForRequest(r.id)).find((x) => x.id === pid);
  if (!p || p.status === "withdrawn") notFound();
  const [versions, thread] = await Promise.all([proposalVersions(p.id), proposalThread(p.id)]);
  const selectable = SELECTABLE_STATUSES.includes(r.status) && !r.acceptedProposalId;
  const canDecide = selectable && ["submitted", "revision_requested"].includes(p.status);
  const chatOpen = !["cancelled", "completed"].includes(r.status) && !["rejected", "not_selected", "withdrawn"].includes(p.status);

  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "طلباتي", href: "/my-requests" }, { label: requestNumber(r.number), href: `/my-requests/${r.id}` }, { label: `عرض ${p.provider.name}` }]}
        title={`عرض ${p.provider.name}`}
        description={
          <span className="flex flex-wrap items-center gap-3">
            <ProposalStatusPill status={p.status} />
            <span>على طلب: {r.title}</span>
            {p.version > 1 && <span>النسخة {p.version}</span>}
          </span>
        }
      />
      <div className="mx-auto grid max-w-7xl gap-6 px-6 py-10 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          {p.status === "revision_requested" && p.clientNote && (
            <p className="border border-warn/30 bg-warn-soft p-4 text-sm leading-7 text-warn rounded-lg">طلبت تعديل العرض: {p.clientNote} — بانتظار النسخة المعدّلة من مقدم الخدمة.</p>
          )}
          {p.status === "rejected" && <p className="border border-danger/30 bg-danger-soft p-4 text-sm text-danger rounded-lg">رفضت هذا العرض{p.clientNote ? `: ${p.clientNote}` : "."}</p>}
          <Section title="شروط العرض" id="terms-h">
            <TermsView t={p} />
          </Section>
          {canDecide && (
            <Section title="قرارك" id="decide-h">
              <ProposalDecision proposalId={p.id} canAccept={p.status === "submitted"} canRevise={p.status === "submitted"} />
            </Section>
          )}
          <Section title="الأسئلة والاستفسارات" id="thread-h">
            <div className="space-y-4">
              <Thread messages={thread} me="client" />
              {chatOpen ? <ProposalMessageForm proposalId={p.id} /> : <p className="text-xs text-muted">المراسلة مغلقة على هذا العرض.</p>}
              <p className="text-xs text-muted">لا تشارك أرقام الهواتف أو وسائل الدفع خارج المنصة؛ الاتفاق والدفع يتمان داخلها لحماية الطرفين.</p>
            </div>
          </Section>
          {versions.length > 1 && (
            <Section title="النسخ السابقة من العرض" id="ver-h">
              <ul className="space-y-2 text-sm">
                {versions.slice(1).map((v) => (
                  <li key={v.id} className="flex flex-wrap gap-x-4 text-muted">
                    <span className="text-charcoal">النسخة {v.version}</span>
                    <span>{fmtIqd(v.terms.price)}</span>
                    <span>{v.terms.durationDays} يوماً</span>
                    <span>{fmtDateTime(v.createdAt)}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="ies-card p-5 text-sm leading-7">
            <p className="flex flex-wrap items-center gap-2 font-bold text-charcoal">
              {p.provider.name} <VerifiedBadge verified={p.provider.verified} />
            </p>
            <p className="text-muted">{p.provider.subtitle}{p.provider.place ? ` · ${p.provider.place}` : ""}</p>
            <p className="text-muted">أنجز {p.provider.completed} طلباً عبر المنصة</p>
            {p.provider.href && (
              <Link href={p.provider.href} className="mt-3 inline-block font-semibold text-charcoal underline hover:text-gold-ink">
                الملف المهني وأعماله
              </Link>
            )}
          </div>
          <p className="border border-line bg-sand p-4 text-xs leading-6 text-muted rounded-lg">
            <CommissionNote />
          </p>
          <Link href={`/my-requests/${r.id}`} className="block text-center text-sm text-muted hover:text-charcoal">
            العودة إلى الطلب
          </Link>
        </aside>
      </div>
    </>
  );
}
