import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ProviderShell from "@/components/provider/ProviderShell";
import Loading from "@/components/ui/Loading";
import { EmptyState, MODE_LABELS } from "@/components/market/bits";
import ProposalForm from "@/components/market/requests/ProposalForm";
import { ProposalMessageForm, WithdrawProposal } from "@/components/market/requests/RequestControls";
import { budgetText, DefList, FileList, ProposalStatusPill, RequestJourney, RequestStatusPill, Section, TermsView, Thread } from "@/components/market/requests/RequestViews";
import { loadMyProvider } from "@/lib/market/provider-page";
import { answerRows, firstName, getRequestForm, providerRequestAccess, providerRequestGone, proposalThread, requestFiles, requestNumber, type RequestGoneReason } from "@/lib/market/requests";
import { btn } from "@/components/ui/controls";
import { CircleSlash } from "lucide-react";
import { bpToPercent, getCommissionRateBp } from "@/lib/market/settings";
import { getDb, schema } from "@/lib/db";
import { eq } from "drizzle-orm";
import { fmtDate } from "@/lib/format";

export const metadata: Metadata = { title: "تفاصيل الطلب", robots: { index: false } };

export default function ProviderRequestPage({ params }: PageProps<"/provider/requests/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await loadMyProvider(`/provider/requests/${id}`);
  const access = await providerRequestAccess(me.user, id);
  if (!access) {
    const gone = await providerRequestGone(me.user, id);
    if (!gone) notFound();
    return <RequestGone gone={gone} company={me.kind === "company"} />;
  }
  const { provider, row, proposal, open, matches } = access;
  const r = row.request;
  const db = await getDb();
  const [form, files, thread, [client], commissionBp] = await Promise.all([
    getRequestForm(row.formKey),
    requestFiles(r.id),
    proposal ? proposalThread(proposal.id) : Promise.resolve([]),
    db.select({ fullName: schema.users.fullName, governorate: schema.users.governorate }).from(schema.users).where(eq(schema.users.id, r.clientId)),
    getCommissionRateBp(),
  ]);
  const editable = !proposal || ["submitted", "revision_requested"].includes(proposal.status);
  const canSubmit = provider.canPropose && provider.live && open && matches && editable;
  const chatOpen = proposal && !["cancelled", "completed"].includes(r.status) && !["rejected", "not_selected", "withdrawn"].includes(proposal.status);

  return (
    <ProviderShell
      title={r.title}
      current="/provider/requests"
      company={me.kind === "company"}
      description={
        <span className="flex flex-wrap items-center gap-3">
          <RequestStatusPill status={r.status} />
          <span>{row.serviceName}</span>
          <span dir="ltr">{requestNumber(r.number)}</span>
        </span>
      }
    >
      <div className="space-y-6">
        <RequestJourney status={r.status} />
        <Section title="تفاصيل الطلب" id="details-h">
          <DefList
            rows={[
              { label: "العميل", value: `${firstName(client?.fullName)}${client?.governorate ? ` · ${client.governorate}` : ""}` },
              { label: "نُشر", value: fmtDate(r.publishedAt) },
              { label: "الوصف", value: r.description },
              ...answerRows(form.fields, r.answers),
              { label: "طريقة التنفيذ", value: MODE_LABELS[r.deliveryMode] ?? r.deliveryMode },
              { label: "الموقع", value: [r.governorate, r.city].filter(Boolean).join("، ") || "—" },
              { label: "ميزانية العميل", value: budgetText(r.budgetMin, r.budgetMax) },
              { label: "الموعد المتوقع", value: r.desiredDate ? fmtDate(r.desiredDate) : "مرن" },
              { label: "عدد العروض المقدمة", value: String(r.proposalCount) },
            ]}
          />
        </Section>
        <Section title={`ملفات الطلب (${files.length})`} id="files-h">
          <FileList files={files} />
        </Section>

        {proposal && (
          <Section title={`عرضك${proposal.version > 1 ? ` — النسخة ${proposal.version}` : ""}`} id="mine-h" actions={<ProposalStatusPill status={proposal.status} />}>
            <div className="space-y-4">
              {proposal.status === "revision_requested" && proposal.clientNote && <p className="border border-warn/30 bg-warn-soft p-4 text-sm leading-7 text-warn rounded-lg">طلب العميل تعديل العرض: {proposal.clientNote}</p>}
              {proposal.status === "rejected" && <p className="border border-danger/30 bg-danger-soft p-4 text-sm text-danger rounded-lg">رفض العميل العرض{proposal.clientNote ? `: ${proposal.clientNote}` : "."}</p>}
              {proposal.status === "not_selected" && <p className="border border-line bg-sand p-4 text-sm text-muted rounded-lg">{r.status === "cancelled" ? "أُلغي الطلب." : "اختار العميل عرضاً آخر."}</p>}
              {proposal.status === "accepted" && (
                <p className="border border-ok/30 bg-ok-soft p-4 text-sm leading-7 text-ok rounded-lg">
                  قبل العميل عرضك. الخطوة التالية مراجعة الاتفاق والموافقة عليه من الطرفين.{" "}
                  <Link href={`/provider/requests/${r.id}/agreement`} className="font-semibold underline">
                    فتح الاتفاق
                  </Link>{" · "}
                  <Link href={`/provider/requests/${r.id}/workspace`} className="font-semibold underline">
                    مساحة العمل
                  </Link>
                </p>
              )}
              <TermsView t={proposal} />
              {provider.canPropose && editable && <WithdrawProposal proposalId={proposal.id} />}
            </div>
          </Section>
        )}

        {canSubmit ? (
          <Section title={proposal ? "تعديل العرض" : "تقديم عرض"} id="form-h">
            <ProposalForm requestId={r.id} editing={!!proposal} commission={bpToPercent(proposal?.commissionBp ?? commissionBp)} initial={proposal ?? {}} />
          </Section>
        ) : !proposal ? (
          <p className="border border-warn/30 bg-warn-soft p-4 text-sm text-warn rounded-lg">
            {!provider.canPropose ? "صلاحيتك في الشركة لا تسمح بتقديم العروض." : !provider.live ? "حسابك لا يستقبل طلبات حالياً." : "الطلب لا يستقبل عروضاً حالياً."}
          </p>
        ) : null}

        {proposal && (
          <Section title="الأسئلة والاستفسارات مع العميل" id="thread-h">
            <div className="space-y-4">
              <Thread messages={thread} me="provider" />
              {chatOpen ? <ProposalMessageForm proposalId={proposal.id} /> : <p className="text-xs text-muted">المراسلة مغلقة على هذا العرض.</p>}
            </div>
          </Section>
        )}
      </div>
    </ProviderShell>
  );
}

const GONE_TEXT: Record<RequestGoneReason, string> = {
  cancelled: "أُلغي هذا الطلب، فلم يعد يستقبل عروضاً.",
  closed: "أُغلق باب العروض على هذا الطلب: اختار العميل عرضاً، أو انتقل الطلب إلى مرحلة لاحقة.",
  not_available: "لم يعد هذا الطلب ضمن الطلبات المتاحة لحسابك، لأن خدماتك أو منطقتك أو حالة حسابك تغيّرت منذ وصول الإشعار.",
};

/** بدل 404: طلب وصل إشعار عنه لمقدم الخدمة ثم لم يعد متاحاً له */
function RequestGone({ gone, company }: { gone: { number: string; title: string; reason: RequestGoneReason }; company: boolean }) {
  return (
    <ProviderShell title="الطلب لم يعد متاحاً" current="/provider/requests" company={company} description={<span dir="ltr">{gone.number}</span>}>
      <EmptyState
        icon={CircleSlash}
        title={gone.title}
        action={
          <>
            <Link href="/provider/requests?tab=new" className={btn.dark}>
              الطلبات المتاحة لك الآن
            </Link>
            <Link href="/notifications" className={btn.ghost}>
              العودة إلى الإشعارات
            </Link>
          </>
        }
      >
        <p data-testid="request-gone" data-reason={gone.reason}>{GONE_TEXT[gone.reason]}</p>
      </EmptyState>
    </ProviderShell>
  );
}
