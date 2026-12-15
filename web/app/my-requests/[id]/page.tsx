import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftRight, Info } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import { EmptyState, VerifiedBadge } from "@/components/market/bits";
import { ArchiveFileButton, CancelRequest, ReceivingToggle, RequestFileUploader, SubmitRequestButton } from "@/components/market/requests/RequestControls";
import { budgetText, DefList, FileList, LogList, ProposalStatusPill, RequestJourney, RequestStatusPill, Section } from "@/components/market/requests/RequestViews";
import { getCurrentUser } from "@/lib/auth/session";
import {
  answerRows,
  CANCELLABLE_STATUSES,
  FILE_STATUSES,
  getRequestForm,
  getRequestRow,
  OPEN_STATUSES,
  proposalsForRequest,
  requestFiles,
  requestLog,
  requestNumber,
} from "@/lib/market/requests";
import { MODE_LABELS } from "@/components/market/bits";
import { acceptAttr, acceptLabel } from "@/lib/storage/file-kinds";
import { fmtDate, fmtIqd } from "@/lib/format";
import { btn } from "@/components/ui/controls";

export const metadata: Metadata = { title: "تفاصيل الطلب", robots: { index: false } };

const KINDS = ["drawing", "image", "sheet", "doc"] as const;

export default function MyRequestPage({ params }: PageProps<"/my-requests/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/my-requests/${id}`);
  const row = await getRequestRow(id);
  if (!row || (row.request.clientId !== user.id && !(user.role === "admin" && user.phone))) notFound();
  const r = row.request;
  const isOwner = r.clientId === user.id;
  const [form, files, log, proposals] = await Promise.all([getRequestForm(row.formKey), requestFiles(r.id), requestLog(r.id), proposalsForRequest(r.id)]);
  const visible = proposals.filter((p) => p.status !== "withdrawn");
  const accepted = proposals.find((p) => p.id === r.acceptedProposalId);
  const draft = r.status === "draft";

  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "طلباتي", href: "/my-requests" }, { label: requestNumber(r.number) }]}
        title={r.title}
        description={
          <span className="flex flex-wrap items-center gap-3">
            <RequestStatusPill status={r.status} />
            <span>{row.serviceName}</span>
            <span dir="ltr">{requestNumber(r.number)}</span>
          </span>
        }
        actions={
          isOwner && draft ? (
            <Link href={`/services/${row.categorySlug}/${row.serviceSlug}/request?edit=${r.id}`} className={btn.outline}>
              تعديل المسودة
            </Link>
          ) : undefined
        }
      />
      <div className="mx-auto grid max-w-7xl gap-6 px-5 pb-12 pt-6 sm:px-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <RequestJourney status={r.status} />
          {isOwner && draft && (
            <Section title="الطلب مسودة — لم يُرسل بعد" id="draft-h">
              <div className="space-y-5">
                <p className="text-sm leading-7 text-muted">راجع التفاصيل وأرفق المخططات أو الصور، ثم أرسل الطلب ليصل إلى مقدمي الخدمة المطابقين.</p>
                <SubmitRequestButton requestId={r.id} isGuest={!user.phone} />
              </div>
            </Section>
          )}
          {r.status === "pending_review" && <Note>أُرسل الطلب وهو بانتظار المراجعة الأولية من إدارة المنصة قبل نشره لمقدمي الخدمة.</Note>}
          {r.status === "cancelled" && <Note tone="danger">أُلغي الطلب{r.cancelReason ? `: ${r.cancelReason}` : "."}</Note>}
          {accepted && (
            <Note tone="ok">
              اخترت عرض <strong>{accepted.provider.name}</strong> بمبلغ {fmtIqd(accepted.price)}. الخطوة التالية مراجعة الاتفاق والموافقة عليه من الطرفين.{" "}
              <Link href={`/my-requests/${r.id}/agreement`} className="font-semibold underline">
                فتح الاتفاق
              </Link>{" · "}
              <Link href={`/my-requests/${r.id}/workspace`} className="font-semibold underline">
                مساحة العمل
              </Link>
            </Note>
          )}

          {!draft && r.status !== "pending_review" && (
            <Section
              title={`العروض (${visible.length})`}
              id="props-h"
              actions={
                visible.length >= 2 ? (
                  <Link href={`/my-requests/${r.id}/compare`} className={btn.outline}>
                    <ArrowLeftRight aria-hidden className="size-4" /> مقارنة العروض
                  </Link>
                ) : undefined
              }
            >
              {visible.length === 0 ? (
                <EmptyState title="لم تصل عروض بعد">
                  {OPEN_STATUSES.includes(r.status) ? "أُبلغ مقدمو الخدمة المطابقون بطلبك. يصلك إشعار عند وصول أي عرض." : "لا توجد عروض على هذا الطلب."}
                </EmptyState>
              ) : (
                <ul className="grid gap-4 md:grid-cols-2">
                  {visible.map((p) => (
                    <li key={p.id} className={`flex flex-col gap-4 rounded-lg border bg-white p-4 sm:p-5 ${p.id === r.acceptedProposalId ? "border-ok/50 ring-2 ring-ok/15" : "border-line"}`}>
                      <div className="flex min-w-0 items-start gap-3">
                        <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-heading text-sm font-bold text-beige-light">
                          {initials(p.provider.name)}
                        </span>
                        <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 font-semibold text-charcoal">
                          {p.provider.href ? (
                            <Link href={p.provider.href} className="underline decoration-gold/50 underline-offset-4 hover:text-gold-ink">
                              {p.provider.name}
                            </Link>
                          ) : (
                            p.provider.name
                          )}{" "}
                          <VerifiedBadge verified={p.provider.verified} />
                          {p.provider.href && (
                            <Link href={p.provider.href} className="text-xs font-normal text-gold-ink hover:text-charcoal">
                              الملف المهني
                            </Link>
                          )}
                        </p>
                          <p className="mt-0.5 text-xs leading-5 text-muted">
                            {p.provider.subtitle}
                            {p.provider.place ? ` · ${p.provider.place}` : ""} · أنجز {p.provider.completed} طلباً عبر المنصة
                          </p>
                        </div>
                        <ProposalStatusPill status={p.status} />
                      </div>
                      <div className="mt-auto flex flex-wrap items-end justify-between gap-3 border-t border-line pt-4">
                        <div className="text-sm">
                          <p className="text-lg font-bold text-charcoal">{fmtIqd(p.price)}</p>
                          <p className="text-xs text-muted">{p.durationDays} يوماً · {p.revisionsIncluded} تعديلات</p>
                        </div>
                        <Link href={`/my-requests/${r.id}/proposals/${p.id}`} className={btn.outline}>
                          التفاصيل
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          )}

          <Section title="تفاصيل الطلب" id="details-h">
            <DefList
              rows={[
                { label: "الوصف", value: r.description },
                ...answerRows(form.fields, r.answers),
                { label: "طريقة التنفيذ", value: MODE_LABELS[r.deliveryMode] ?? r.deliveryMode },
                { label: "الموقع", value: [r.governorate, r.city].filter(Boolean).join("، ") || "—" },
                { label: "الميزانية", value: budgetText(r.budgetMin, r.budgetMax) },
                { label: "الموعد المتوقع", value: r.desiredDate ? fmtDate(r.desiredDate) : "مرن" },
              ]}
            />
          </Section>

          <Section title={`الملفات (${files.length})`} id="files-h">
            <div className="space-y-4">
              <FileList files={files} actions={isOwner && draft ? (fid) => <ArchiveFileButton fileId={fid} /> : undefined} />
              {isOwner && FILE_STATUSES.includes(r.status) && <RequestFileUploader requestId={r.id} accept={acceptAttr([...KINDS])} hint={`${form.filesHint ? form.filesHint + " " : ""}الصيغ: ${acceptLabel([...KINDS])}.`} />}
              {!draft && <p className="text-xs text-muted">الملفات يراها مقدمو الخدمة المطابقون لطلبك فقط، لا تظهر للعامة.</p>}
            </div>
          </Section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {isOwner && (OPEN_STATUSES.includes(r.status) || r.status === "awaiting_selection") && (
            <div className="ies-card p-5">
              <ReceivingToggle requestId={r.id} open={r.status === "awaiting_selection"} />
            </div>
          )}
          <div className="ies-card p-5">
            <p className="mb-4 text-sm font-bold text-charcoal">سجل الحالة</p>
            <div tabIndex={0} role="region" aria-label="سجل حالة الطلب" className="max-h-[26rem] overflow-y-auto pe-1">
              <LogList rows={log} />
            </div>
          </div>
          {isOwner && CANCELLABLE_STATUSES.includes(r.status) && <CancelRequest requestId={r.id} draft={draft} />}
        </aside>
      </div>
    </>
  );
}

/** حرفان أوليان لاسم مقدم الخدمة (بدل الشعار) */
function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join(" ");
}

function Note({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "ok" | "danger" }) {
  const cls = { info: "border-info/25 bg-info-soft text-info", ok: "border-ok/30 bg-ok-soft text-ok", danger: "border-danger/30 bg-danger-soft text-danger" }[tone];
  return (
    <p role="status" className={`flex gap-2 border p-4 text-sm leading-7 ${cls} rounded-lg`}>
      <Info aria-hidden className="mt-1 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
