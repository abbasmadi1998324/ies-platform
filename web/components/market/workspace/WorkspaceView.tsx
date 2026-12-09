import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CheckCircle2, Circle, Download, Info } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import { RequestStatusPill, Section } from "@/components/market/requests/RequestViews";
import {
  AnswerWorkItem,
  ArchiveWsFile,
  AuthorizeStart,
  CloseWorkItem,
  DecideFinal,
  DecideSubmission,
  DisputeStatement,
  FinalDelivery,
  OpenDisputeForm,
  RateForm,
  WithdrawDispute,
  MessageComposer,
  OpenWorkItem,
  StartExecution,
  StartStage,
  SubmitStage,
  WorkspaceUploader,
  type StageOption,
} from "./WorkspaceControls";
import { getCurrentUser } from "@/lib/auth/session";
import { getRequestRow, requestNumber } from "@/lib/market/requests";
import { agreementNumber, agreementParties, getAgreementByRequest, versionOf } from "@/lib/market/agreements";
import {
  ITEM_KIND_LABELS,
  ITEM_STATUS_LABELS,
  SIDE_NAMES,
  STAGE_STATUS_LABELS,
  WS_EVENT_LABELS,
  WS_LOCKED_STATUSES,
  ensureWorkspace,
  scheduleFor,
  workspaceEvents,
  workspaceFiles,
  workspaceItems,
  workspaceRole,
  workspaceStages,
  workspaceSubmissions,
  workspaceThread,
  type WsFile,
} from "@/lib/market/workspace";
import { acceptAttr, acceptLabel } from "@/lib/storage/file-kinds";
import {
  ACTIVE_DISPUTE,
  DISPUTABLE_STATUSES,
  DISPUTE_CATEGORIES,
  DISPUTE_KIND_LABELS,
  DISPUTE_STATUS_LABELS,
  RESOLUTION_LABELS,
  accessGrants,
  disputeMessages,
  disputeNumber,
  disputesForRequest,
  finalDeliveryBlockers,
  reviewsForRequest,
} from "@/lib/market/completion";
import { fmtDateTime, fmtIqd } from "@/lib/format";
import { btn } from "@/components/ui/controls";

const KINDS = ["drawing", "image", "sheet", "doc"] as const;

/** مساحة العمل — نفس العرض للعميل (/my-requests/[id]/workspace) ومقدم الخدمة (/provider/requests/[id]/workspace) */
export default async function WorkspaceView({ requestId, viewer }: { requestId: string; viewer: "client" | "provider" }) {
  const base = viewer === "client" ? `/my-requests/${requestId}` : `/provider/requests/${requestId}`;
  const user = await getCurrentUser();
  if (!user || !user.phone) redirect(`/login?next=${encodeURIComponent(`${base}/workspace`)}`);
  if (!/^[0-9a-f-]{36}$/i.test(requestId)) notFound();
  const row = await getRequestRow(requestId);
  if (!row) notFound();
  const a = await getAgreementByRequest(row.request.id);
  if (!a) notFound();
  // لا وصول اعتيادي للإدارة: الدور يُحسم من طرفي الاتفاق فقط
  const role = await workspaceRole(user, a);
  if (!role || role.side !== viewer) notFound();
  const r = row.request;
  const parties = await agreementParties(a);

  const header = (
    <PageHeader
      crumbs={
        viewer === "client"
          ? [{ label: "الرئيسية", href: "/" }, { label: "طلباتي", href: "/my-requests" }, { label: requestNumber(r.number), href: base }, { label: "مساحة العمل" }]
          : [{ label: "لوحة مقدم الخدمة", href: "/provider" }, { label: "الطلبات", href: "/provider/requests" }, { label: requestNumber(r.number), href: base }, { label: "مساحة العمل" }]
      }
      title={`مساحة العمل: ${r.title}`}
      description={
        <span className="flex flex-wrap items-center gap-3">
          <RequestStatusPill status={r.status} />
          <span dir="ltr">{agreementNumber(a.number)}</span>
          <span>
            {parties.client.name} و{parties.provider.name}
          </span>
        </span>
      }
      actions={
        <span className="flex flex-wrap gap-2">
          <Link href={`${base}/agreement`} className={btn.outline}>
            الاتفاق
          </Link>
          <Link href={base} className={btn.ghost}>
            العودة إلى الطلب
          </Link>
        </span>
      }
    />
  );

  const ws = await ensureWorkspace(a);
  if (!ws)
    return (
      <>
        {header}
        <div className="mx-auto max-w-3xl px-6 py-10">
          <Note>
            تُفتح مساحة العمل بعد أن يعتمد الطرفان الاتفاق.{" "}
            <Link href={`${base}/agreement`} className="font-semibold underline">
              فتح الاتفاق
            </Link>
          </Note>
        </div>
      </>
    );

  const [stages, allStages, submissions, items, files, events, thread, inForce] = await Promise.all([
    workspaceStages(ws.id),
    workspaceStages(ws.id, true),
    workspaceSubmissions(ws.id),
    workspaceItems(ws.id),
    workspaceFiles(ws.id),
    workspaceEvents(ws.id),
    workspaceThread(a.proposalId),
    versionOf(a.id, a.approvedVersion!),
  ]);
  const schedule = await scheduleFor(a.id, a.approvedVersion!);
  const [disputes, reviews, blockers] = await Promise.all([disputesForRequest(r.id), reviewsForRequest(r.id), finalDeliveryBlockers(ws.id)]);
  const disputeIds = disputes.map((d) => d.id);
  const [dMessages, grants] = await Promise.all([disputeMessages(disputeIds), accessGrants(disputeIds)]);
  const locked = (WS_LOCKED_STATUSES as readonly string[]).includes(r.status) || a.status === "cancelled";
  const verified = !!user.phoneVerified;
  const canAct = role.canAct && !locked && verified;
  const side = role.side;
  const accept = acceptAttr([...KINDS]);
  const hint = acceptLabel([...KINDS]);
  const progress = stages.filter((s) => s.status === "approved").reduce((x, s) => x + s.percent, 0);
  const stageLabel = (id: string | null) => {
    const s = allStages.find((x) => x.id === id);
    return s ? `${s.position + 1}. ${s.title}` : null;
  };
  const options: StageOption[] = stages.map((s) => ({ id: s.id, label: `${s.position + 1}. ${s.title}` }));
  const included = inForce?.terms.revisionsIncluded ?? 0;
  const changesLeft = Math.max(0, included - ws.changeRequestsUsed);
  const filesOf = (pred: (f: WsFile) => boolean) => files.filter(({ f }) => pred(f));
  const finals = submissions.filter((b) => b.kind === "final");
  const pendingFinal = finals.find((b) => b.status === "pending");
  // النزاعات والتقييم تعمل خارج قفل مساحة العمل (أثناء النزاع وبعد الإكمال)، بشروطها في الخادم
  const canParty = role.canAct && verified && a.status !== "cancelled";
  const activeDispute = disputes.find((d) => d.kind === "dispute" && (ACTIVE_DISPUTE as readonly string[]).includes(d.status));
  const allowDispute = (DISPUTABLE_STATUSES as readonly string[]).includes(r.status);
  const allowComplaint = r.status !== "cancelled";
  const myReview = reviews.find((x) => x.raterSide === side);
  const theirReview = reviews.find((x) => x.raterSide !== side);
  const categories = Object.entries(DISPUTE_CATEGORIES).map(([value, label]) => ({ value, label }));

  return (
    <>
      {header}
      <div className="mx-auto grid max-w-7xl gap-6 px-6 py-10 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <Note>الدفع الإلكتروني غير مفعّل في المنصة حالياً: لا تُحصَّل أي مبالغ عبر المنصة، ولا يُسجَّل الطلب مدفوعاً، والمبالغ المعروضة تقديرية من الاتفاق.</Note>
          {r.status === "completed" && (
            <Note>
              <span data-testid="ws-completed">اكتمل الطلب{ws.completedAt ? ` في ${fmtDateTime(ws.completedAt)}` : ""}.</span> مساحة العمل للاطلاع، ويبقى التقييم وتقديم الشكاوى متاحين.
            </Note>
          )}
          {activeDispute && (
            <Note tone="danger">
              <span data-testid="ws-disputed">الطلب مجمّد بسبب {disputeNumber(activeDispute.number)}</span>: لا تسليم ولا قبول ولا تعديل حتى تصدر إدارة المنصة قرارها. يمكن للطرفين إضافة إفاداتهما وأدلتهما.
            </Note>
          )}
          {locked && r.status !== "completed" && !activeDispute && <Note tone="danger">الطلب مغلق؛ مساحة العمل للاطلاع فقط.</Note>}
          {!locked && !role.canAct && <Note>دورك في الشركة يسمح بالاطلاع والمتابعة فقط. التنفيذ للمالك والمدير ومدير المشروع.</Note>}
          {!locked && role.canAct && !verified && (
            <Note>
              وثّق رقم هاتفك أولاً لتتمكن من التصرف في مساحة العمل.{" "}
              <Link href={`/account/verify-phone?next=${encodeURIComponent(`${base}/workspace`)}`} className="font-semibold underline">
                توثيق الرقم
              </Link>
            </Note>
          )}

          {/* التقدّم */}
          <div className="border border-charcoal/10 bg-white p-5" data-workspace-id={ws.id} data-request-status={r.status}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-bold text-charcoal">نسبة الإنجاز المعتمدة</p>
              <p className="text-2xl font-bold text-charcoal" data-testid="ws-progress">
                {progress}%
              </p>
            </div>
            <div className="mt-3 h-2 bg-charcoal/10" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="نسبة الإنجاز">
              <div className="h-2 bg-gold" style={{ width: `${progress}%` }} />
            </div>
            <p className="mt-2 text-xs text-muted">تُحسب من نسب المراحل التي اعتمدها العميل فقط، كما حددها الاتفاق (النسخة {a.approvedVersion}).</p>
          </div>

          {/* بدء العمل */}
          {!ws.startedAt && (
            <Section title="بدء العمل" id="start-h">
              <ol className="space-y-4 text-sm">
                <Step done={!!ws.startAuthorizedAt} title="إذن العميل ببدء العمل" at={ws.startAuthorizedAt}>
                  {!ws.startAuthorizedAt && side === "client" && canAct && r.status === "awaiting_payment" && <AuthorizeStart workspaceId={ws.id} />}
                  {!ws.startAuthorizedAt && side === "provider" && <p className="text-muted">بانتظار إذن العميل.</p>}
                </Step>
                <Step done={false} title="إعلان مقدم الخدمة بدء التنفيذ" at={null}>
                  {ws.startAuthorizedAt && side === "provider" && canAct && <StartExecution workspaceId={ws.id} />}
                  {ws.startAuthorizedAt && side === "client" && <p className="text-muted">بانتظار إعلان مقدم الخدمة بدء التنفيذ.</p>}
                </Step>
              </ol>
            </Section>
          )}
          {ws.startedAt && (
            <p className="text-sm text-muted">
              أذن العميل بالبدء في {fmtDateTime(ws.startAuthorizedAt)} · بدأ التنفيذ في {fmtDateTime(ws.startedAt)} على نسخة الاتفاق {ws.startedOnVersion}.
            </p>
          )}

          {/* المراحل */}
          <Section title={`مراحل التنفيذ (${stages.length})`} id="stages-h">
            <ol className="space-y-4">
              {stages.map((s) => {
                const subs = submissions.filter((b) => b.stageId === s.id);
                const pendingSub = subs.find((b) => b.status === "pending");
                const sch = schedule.find((x) => x.position === s.position);
                return (
                  <li key={s.id} className="border border-charcoal/10 p-4" data-testid={`stage-${s.position}`} data-stage-id={s.id}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-charcoal">
                        {s.position + 1}. {s.title} <span className="font-normal text-muted">— {s.percent}% · {fmtIqd(s.amount)}</span>
                      </p>
                      <span className={`border px-2 py-0.5 text-xs ${s.status === "approved" ? "border-ok/30 bg-ok-soft text-ok" : "border-charcoal/15 text-charcoal"}`} data-testid="stage-status">
                        {STAGE_STATUS_LABELS[s.status]}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      {s.startedAt && `بدأت ${fmtDateTime(s.startedAt)}`}
                      {s.submittedAt && ` · آخر تسليم ${fmtDateTime(s.submittedAt)}`}
                      {s.approvedAt && ` · اعتُمدت ${fmtDateTime(s.approvedAt)}`}
                      {s.sourceVersion !== 1 && ` · من نسخة الاتفاق ${s.sourceVersion}`}
                    </p>
                    {side === "provider" && sch && (
                      <p className="mt-1 text-xs text-muted">
                        تقديري: عمولة المنصة {fmtIqd(sch.commission)} · صافيك {fmtIqd(sch.providerNet)} (غير مستحق قبل عملية دفع مؤكدة)
                      </p>
                    )}
                    <div className="mt-3 space-y-3">
                      {side === "provider" && canAct && ws.startedAt && s.status === "pending" && <StartStage workspaceId={ws.id} stageId={s.id} />}
                      {side === "provider" && canAct && s.status === "in_progress" && <SubmitStage workspaceId={ws.id} stageId={s.id} accept={accept} />}
                      {side === "client" && canAct && pendingSub && <DecideSubmission workspaceId={ws.id} submissionId={pendingSub.id} />}
                      {subs.length > 0 && (
                        <ul className="space-y-2 border-t border-charcoal/10 pt-3 text-sm">
                          {subs.map((b) => (
                            <li key={b.id} data-submission-id={b.id} data-status={b.status}>
                              <p className="text-charcoal">
                                تسليم {fmtDateTime(b.createdAt)} — <span className="font-semibold">{b.status === "pending" ? "بانتظار مراجعة العميل" : b.status === "approved" ? "معتمد" : "طُلب تعديله"}</span>
                              </p>
                              <p className="whitespace-pre-line text-muted">{b.note}</p>
                              {b.decisionNote && <p className="text-danger">ملاحظة العميل: {b.decisionNote}</p>}
                              <FileLinks files={filesOf((f) => f.submissionId === b.id)} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </Section>

          {/* طلبات التوضيح والتعديل */}
          <Section title="طلبات التوضيح والتعديل" id="items-h">
            <div className="space-y-4">
              <p className="text-sm text-muted">
                التعديلات المشمولة في الاتفاق: {included} · المستخدم: {ws.changeRequestsUsed} · المتبقي: <span data-testid="changes-left">{changesLeft}</span>. أي تعديل إضافي يحتاج نسخة جديدة من الاتفاق.
              </p>
              {side === "client" && canAct && <OpenWorkItem workspaceId={ws.id} stages={options} changesLeft={changesLeft} started={!!ws.startedAt} accept={accept} />}
              {items.length === 0 ? (
                <p className="text-sm text-muted">لا توجد طلبات.</p>
              ) : (
                <ul className="space-y-3">
                  {items.map((it) => (
                    <li key={it.id} className="border border-charcoal/10 p-4 text-sm" data-testid="work-item" data-item-id={it.id} data-status={it.status}>
                      <p className="font-semibold text-charcoal">
                        {ITEM_KIND_LABELS[it.kind]} · {ITEM_STATUS_LABELS[it.status]}
                        {it.stageId && <span className="font-normal text-muted"> · {stageLabel(it.stageId)}</span>}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-charcoal">{it.body}</p>
                      <p className="text-xs text-muted">{fmtDateTime(it.createdAt)}</p>
                      <FileLinks files={filesOf((f) => f.requestItemId === it.id && f.side === "client")} />
                      {it.response && (
                        <div className="mt-2 border-r-2 border-gold/50 pr-3">
                          <p className="text-xs text-muted">رد مقدم الخدمة · {fmtDateTime(it.respondedAt)}</p>
                          <p className="whitespace-pre-line">{it.response}</p>
                          <FileLinks files={filesOf((f) => f.requestItemId === it.id && f.side === "provider")} />
                        </div>
                      )}
                      {it.rejections > 0 && <p className="text-xs text-muted">أعاد العميل فتحه {it.rejections} مرة (التفاصيل في السجل الزمني).</p>}
                      <div className="mt-3">
                        {side === "provider" && canAct && it.status === "open" && <AnswerWorkItem workspaceId={ws.id} itemId={it.id} accept={accept} />}
                        {side === "client" && canAct && it.status === "answered" && <CloseWorkItem workspaceId={ws.id} itemId={it.id} />}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Section>

          {/* التسليم النهائي */}
          {ws.startedAt && (
            <Section title="التسليم النهائي" id="final-h">
              <div className="space-y-4">
                <p className="text-sm text-muted">
                  التسليم النهائي إجراء رسمي من مقدم الخدمة بعد اعتماد كل المراحل. يقبله العميل فيكتمل الطلب، أو يطلب تعديلاً ضمن التعديلات المشمولة في الاتفاق (المتبقي: {changesLeft}).
                </p>
                {side === "provider" && canAct && (r.status === "in_progress" || r.status === "revision_requested") &&
                  (blockers.length ? (
                    <ul className="list-disc space-y-1 pr-5 text-sm text-muted" data-testid="final-blockers">
                      {blockers.map((b) => (
                        <li key={b}>{b}</li>
                      ))}
                    </ul>
                  ) : (
                    <FinalDelivery workspaceId={ws.id} accept={accept} />
                  ))}
                {side === "client" && canAct && pendingFinal && r.status === "awaiting_client_review" && <DecideFinal workspaceId={ws.id} submissionId={pendingFinal.id} changesLeft={changesLeft} />}
                {side === "provider" && pendingFinal && <p className="text-sm text-muted">التسليم النهائي بانتظار قرار العميل.</p>}
                {finals.length > 0 ? (
                  <ul className="space-y-3 text-sm">
                    {finals.map((b) => (
                      <li key={b.id} className="border border-charcoal/10 p-3" data-final-id={b.id} data-status={b.status}>
                        <p className="text-charcoal">
                          تسليم نهائي {fmtDateTime(b.createdAt)} — <span className="font-semibold">{b.status === "pending" ? "بانتظار قرار العميل" : b.status === "approved" ? "قبله العميل" : "طلب العميل تعديله"}</span>
                        </p>
                        <p className="whitespace-pre-line text-muted">{b.note}</p>
                        {b.decisionNote && <p className={b.status === "rejected" ? "text-danger" : "text-muted"}>ملاحظة العميل: {b.decisionNote}</p>}
                        <FileLinks files={filesOf((f) => f.submissionId === b.id)} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted">لا يوجد تسليم نهائي بعد.</p>
                )}
              </div>
            </Section>
          )}

          {/* التقييم */}
          {r.status === "completed" && (
            <Section title="التقييم" id="review-h">
              <div className="space-y-4 text-sm" data-testid="ws-reviews">
                {myReview ? (
                  <p>
                    تقييمك: <span className="font-semibold" data-testid="my-rating">{myReview.rating} / 5</span>
                    {myReview.comment && <span className="text-muted"> — {myReview.comment}</span>}
                  </p>
                ) : canParty ? (
                  <RateForm workspaceId={ws.id} target={side === "client" ? parties.provider.name : parties.client.name} />
                ) : (
                  <p className="text-muted">لم تقيّم بعد.</p>
                )}
                <p className="text-muted">{theirReview ? `قيّمك الطرف الآخر: ${theirReview.rating} / 5${theirReview.comment ? ` — ${theirReview.comment}` : ""}` : "لم يقيّمك الطرف الآخر بعد."}</p>
              </div>
            </Section>
          )}

          {/* النزاعات والشكاوى */}
          {(disputes.length > 0 || (canParty && (allowDispute || allowComplaint))) && (
            <Section title="النزاعات والشكاوى" id="disputes-h">
              <div className="space-y-4">
                <p className="text-sm text-muted">
                  تُرفع للإدارة مع أدلتها. لا تطّلع الإدارة على مساحة العمل إلا عند وجود نزاع أو شكوى، وبعد تسجيل سبب الاطلاع، ويظهر لكما هنا من اطّلع ومتى ولماذا. لا يمكن لأي طرف ولا للإدارة حذف الأدلة أو تعديلها.
                </p>
                {canParty && !activeDispute && (allowDispute || allowComplaint) && <OpenDisputeForm workspaceId={ws.id} allowDispute={allowDispute} categories={categories} accept={accept} />}
                <ul className="space-y-4">
                  {disputes.map((d) => {
                    const active = (ACTIVE_DISPUTE as readonly string[]).includes(d.status);
                    const label = `${DISPUTE_KIND_LABELS[d.kind]} ${disputeNumber(d.number)}`;
                    const msgs = dMessages.filter((m) => m.m.disputeId === d.id);
                    const gr = grants.filter((g) => g.g.disputeId === d.id);
                    return (
                      <li key={d.id} className="border border-danger/20 p-4 text-sm" data-dispute-id={d.id} data-status={d.status} data-kind={d.kind}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-bold text-charcoal">
                            <span dir="ltr">{disputeNumber(d.number)}</span> · {DISPUTE_KIND_LABELS[d.kind]} · {DISPUTE_CATEGORIES[d.category] ?? d.category}
                          </p>
                          <span className="border border-charcoal/15 px-2 py-0.5 text-xs">{DISPUTE_STATUS_LABELS[d.status]}</span>
                        </div>
                        <p className="mt-1 text-xs text-muted">
                          فتحه {SIDE_NAMES[d.openedSide]} · {fmtDateTime(d.createdAt)}
                        </p>
                        <p className="mt-2 whitespace-pre-line text-charcoal">{d.description}</p>
                        {d.desiredOutcome && <p className="mt-1 text-muted">الحل المطلوب: {d.desiredOutcome}</p>}
                        <FileLinks files={filesOf((f) => f.disputeId === d.id && f.uploadedBy === d.openedBy && f.createdAt <= d.createdAt)} />
                        {msgs.length > 0 && (
                          <ol className="mt-3 space-y-2 border-t border-charcoal/10 pt-3">
                            {msgs.map(({ m, author }) => (
                              <li key={m.id} className="border-r-2 border-gold/50 pr-3">
                                <p className="text-xs text-muted">
                                  {SIDE_NAMES[m.side] ?? m.side}
                                  {m.side !== "admin" && author ? ` (${author})` : ""} · {fmtDateTime(m.createdAt)}
                                </p>
                                <p className="whitespace-pre-line">{m.body}</p>
                              </li>
                            ))}
                          </ol>
                        )}
                        {(() => {
                          const later = filesOf((f) => f.disputeId === d.id && !(f.uploadedBy === d.openedBy && f.createdAt <= d.createdAt));
                          return later.length ? (
                            <div className="mt-2">
                              <p className="text-xs text-muted">أدلة مضافة لاحقاً:</p>
                              <FileLinks files={later} />
                            </div>
                          ) : null;
                        })()}
                        {d.resolvedAt && (
                          <p className="mt-3 border-t border-charcoal/10 pt-3" data-testid="dispute-resolution">
                            {d.status === "withdrawn" ? `سُحب في ${fmtDateTime(d.resolvedAt)}` : `قرار الإدارة (${fmtDateTime(d.resolvedAt)}): ${RESOLUTION_LABELS[d.resolution ?? ""] ?? d.resolution}`}
                            {d.resolutionNote && <span className="block whitespace-pre-line text-muted">{d.resolutionNote}</span>}
                          </p>
                        )}
                        {gr.length > 0 && (
                          <details className="mt-3 text-xs text-muted">
                            <summary className="cursor-pointer">اطلاع الإدارة ({gr.length})</summary>
                            <ul className="mt-2 space-y-1" data-testid="dispute-grants">
                              {gr.map(({ g, admin }) => (
                                <li key={g.id}>
                                  {admin ?? "موظف"} · {fmtDateTime(g.createdAt)} · السبب: {g.reason}
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                        {canParty && active && (
                          <div className="mt-3 space-y-3 border-t border-charcoal/10 pt-3">
                            <DisputeStatement workspaceId={ws.id} disputeId={d.id} accept={accept} />
                            {d.openedSide === side && <WithdrawDispute disputeId={d.id} label={label} />}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </Section>
          )}

          {/* المحادثة */}
          <Section title="المحادثة" id="chat-h">
            {thread.length === 0 ? (
              <p className="text-sm text-muted">لا توجد رسائل بعد.</p>
            ) : (
              <ol className="max-h-[32rem] space-y-3 overflow-y-auto" data-testid="ws-thread">
                {thread.map(({ msg, sender }) => (
                  <li key={msg.id} className={`max-w-[85%] border p-3 text-sm leading-7 ${msg.side === side ? "ms-auto border-gold/40 bg-gold/10" : "border-charcoal/10 bg-sand"}`}>
                    <p className="text-xs text-muted">
                      {SIDE_NAMES[msg.side]}
                      {sender ? ` · ${sender}` : ""} · {fmtDateTime(msg.createdAt)}
                      {msg.stageId && ` · ${stageLabel(msg.stageId) ?? ""}`}
                      {a.approvedAt && msg.createdAt < a.approvedAt && " · قبل اعتماد الاتفاق"}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-charcoal">{msg.body}</p>
                    <FileLinks files={filesOf((f) => f.messageId === msg.id)} />
                  </li>
                ))}
              </ol>
            )}
            {canAct && <MessageComposer workspaceId={ws.id} stages={options} accept={accept} />}
          </Section>

          {/* الملفات */}
          <Section title={`الملفات (${files.length})`} id="files-h">
            <div className="space-y-4">
              {canAct && <WorkspaceUploader workspaceId={ws.id} stages={options} accept={accept} hint={hint} />}
              {files.length === 0 ? (
                <p className="text-sm text-muted">لا توجد ملفات بعد.</p>
              ) : (
                <ul className="divide-y divide-charcoal/10 border border-charcoal/10 text-sm" data-testid="ws-files">
                  {files.map(({ f, uploader }) => (
                    <li key={f.id} className="flex flex-wrap items-center gap-3 p-3" data-file-id={f.id}>
                      <a href={`/api/workspace/files/${f.id}`} className="font-medium text-charcoal underline">
                        {f.fileName}
                      </a>
                      <span className="text-xs text-muted">
                        {(f.size / 1048576).toFixed(2)} م.ب · {SIDE_NAMES[f.side]}
                        {uploader ? ` (${uploader})` : ""} · {fmtDateTime(f.createdAt)}
                        {f.stageId && ` · ${stageLabel(f.stageId)}`}
                        {f.disputeId ? " · دليل نزاع" : f.submissionId ? " · مرفق تسليم" : f.messageId ? " · مرفق رسالة" : f.requestItemId ? " · مرفق طلب" : ""}
                      </span>
                      {canAct && f.uploadedBy === user.id && !f.messageId && !f.submissionId && !f.requestItemId && !f.disputeId && !disputes.length && <ArchiveWsFile workspaceId={ws.id} fileId={f.id} />}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Section>

          {/* جدول الدفعات التقديري */}
          <Section title="جدول الدفعات التقديري" id="schedule-h">
            <p className="mb-3 text-sm text-muted">من النسخة السارية للاتفاق. تقديري فقط — لا يمثل مبلغاً محصّلاً أو مستحقاً أو مدفوعاً، ولا توجد بوابة دفع مفعّلة.</p>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-charcoal/10 text-right text-muted">
                  <th className="py-2 font-medium">المرحلة</th>
                  <th className="py-2 font-medium">النسبة</th>
                  <th className="py-2 font-medium">القيمة</th>
                  {side === "provider" && <th className="py-2 font-medium">العمولة</th>}
                  {side === "provider" && <th className="py-2 font-medium">صافي مقدم الخدمة</th>}
                </tr>
              </thead>
              <tbody>
                {schedule.map((x) => (
                  <tr key={x.id} className="border-b border-charcoal/5">
                    <td className="py-2">{x.title}</td>
                    <td className="py-2">{x.percent}%</td>
                    <td className="py-2">{fmtIqd(x.gross)}</td>
                    {side === "provider" && <td className="py-2">{fmtIqd(x.commission)}</td>}
                    {side === "provider" && <td className="py-2">{fmtIqd(x.providerNet)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="max-h-[80vh] overflow-y-auto border border-charcoal/10 bg-white p-5">
            <p className="mb-3 text-sm font-bold text-charcoal">السجل الزمني</p>
            <ol className="space-y-3 text-sm" data-testid="ws-timeline">
              {events.map(({ e, actor }) => (
                <li key={e.id} className="border-r-2 border-gold/50 pr-3">
                  <p className="font-medium text-charcoal">{WS_EVENT_LABELS[e.action] ?? e.action}</p>
                  <p className="text-xs text-muted">
                    {SIDE_NAMES[e.side] ?? e.side}
                    {actor ? ` (${actor})` : ""} · {fmtDateTime(e.createdAt)}
                  </p>
                  {e.stageId && <p className="text-xs text-muted">{stageLabel(e.stageId)}</p>}
                  {e.note && <p className="text-xs text-muted">{e.note}</p>}
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </>
  );
}

function FileLinks({ files }: { files: { f: WsFile }[] }) {
  if (!files.length) return null;
  return (
    <ul className="mt-1 flex flex-wrap gap-2">
      {files.map(({ f }) => (
        <li key={f.id}>
          <a href={`/api/workspace/files/${f.id}`} className="inline-flex items-center gap-1 border border-charcoal/15 bg-white px-2 py-0.5 text-xs text-charcoal hover:border-charcoal">
            <Download aria-hidden className="size-3" /> {f.fileName}
          </a>
        </li>
      ))}
    </ul>
  );
}

function Step({ done, title, at, children }: { done: boolean; title: string; at: Date | null; children?: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      {done ? <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-ok" /> : <Circle aria-hidden className="mt-0.5 size-5 shrink-0 text-charcoal/30" />}
      <div className="min-w-0 flex-1 space-y-2">
        <p className="font-semibold text-charcoal">
          {title}
          {at && <span className="font-normal text-muted"> — {fmtDateTime(at)}</span>}
        </p>
        {children}
      </div>
    </li>
  );
}

function Note({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "danger" }) {
  const cls = { info: "border-info/25 bg-info-soft text-info", danger: "border-danger/30 bg-danger/5 text-danger" }[tone];
  return (
    <div role="status" className={`flex gap-2 border p-4 text-sm leading-7 ${cls}`}>
      <Info aria-hidden className="mt-1 size-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}
