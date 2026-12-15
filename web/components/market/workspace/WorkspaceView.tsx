import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, ArrowLeftCircle, CheckCircle2, Circle, Download, FileText, Hourglass, Info } from "lucide-react";
import Tabs, { type TabDef } from "@/components/ui/Tabs";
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

  // ——— ملخصات للعرض فقط (مشتقة من نفس البيانات؛ لا تغيّر أي منطق) ———
  const pendingSubStage = stages.find((s) => submissions.some((b) => b.stageId === s.id && b.status === "pending"));
  const inProgStage = stages.find((s) => s.status === "in_progress");
  const openItems = items.filter((i) => i.status === "open").length;
  const answeredItems = items.filter((i) => i.status === "answered").length;
  const stageName = (s: { position: number; title: string }) => `${s.position + 1}. ${s.title}`;
  const allApproved = stages.length > 0 && stages.every((s) => s.status === "approved");
  type Next = { text: string; tab?: string; cta?: string; tone?: "danger" | "ok" | "action" | "wait" };
  let next: Next | null = null;
  if (activeDispute) next = { tone: "danger", text: `الطلب مجمّد حتى يصدر قرار الإدارة في ${disputeNumber(activeDispute.number)}. يمكنك إضافة إفادتك وأدلتك.`, tab: "disputes", cta: "فتح النزاعات" };
  else if (r.status === "completed")
    next = !myReview && canParty ? { tone: "action", text: "انتهى العمل. شارك تقييمك للطرف الآخر.", tab: "delivery", cta: "التقييم" } : { tone: "ok", text: "انتهى العمل بنجاح. مساحة العمل متاحة للاطلاع." };
  else if (locked) next = null;
  else if (!ws.startAuthorizedAt)
    next = side === "client" ? { tone: "action", text: "خطوتك التالية: السماح لمقدم الخدمة بالبدء — من قسم «بدء العمل» أدناه." } : { tone: "wait", text: "ننتظر سماح العميل بالبدء." };
  else if (!ws.startedAt)
    next = side === "provider" ? { tone: "action", text: "خطوتك التالية: إعلان بدء التنفيذ — من قسم «بدء العمل» أدناه." } : { tone: "wait", text: "ننتظر إعلان مقدم الخدمة للبدء." };
  else if (pendingFinal)
    next = side === "client" ? { tone: "action", text: "وصلك التسليم النهائي: اقبله أو اطلب تعديلاً.", tab: "delivery", cta: "مراجعة التسليم" } : { tone: "wait", text: "أرسلت التسليم النهائي؛ ننتظر قرار العميل.", tab: "delivery", cta: "عرض التسليم" };
  else if (pendingSubStage)
    next =
      side === "client"
        ? { tone: "action", text: `وصلك تسليم المرحلة ${stageName(pendingSubStage)}: اعتمدها أو اطلب تعديلها.`, tab: "stages", cta: "مراجعة المرحلة" }
        : { tone: "wait", text: `سلّمت المرحلة ${stageName(pendingSubStage)}؛ ننتظر قرار العميل.`, tab: "stages", cta: "عرض المراحل" };
  else if (side === "provider" && openItems) next = { tone: "action", text: `لديك ${openItems} من طلبات التوضيح أو التعديل تنتظر الرد.`, tab: "items", cta: "الرد على الطلبات" };
  else if (side === "client" && answeredItems) next = { tone: "action", text: `ردّ مقدم الخدمة على ${answeredItems} من طلباتك: راجع الرد وأغلق الطلب.`, tab: "items", cta: "مراجعة الردود" };
  else if (inProgStage)
    next =
      side === "provider"
        ? { tone: "action", text: `المرحلة ${stageName(inProgStage)} جارية: سلّمها حين تنتهي.`, tab: "stages", cta: "فتح المراحل" }
        : { tone: "wait", text: `مقدم الخدمة يعمل على المرحلة ${stageName(inProgStage)}.`, tab: "stages", cta: "فتح المراحل" };
  else if (allApproved)
    next = side === "provider" ? { tone: "action", text: "اعتُمدت كل المراحل: أرسل التسليم النهائي.", tab: "delivery", cta: "التسليم النهائي" } : { tone: "wait", text: "اعتُمدت كل المراحل؛ ننتظر التسليم النهائي من مقدم الخدمة." };
  else if (stages.some((s) => s.status === "pending"))
    next = side === "provider" ? { tone: "action", text: "ابدأ المرحلة التالية من تبويب المراحل.", tab: "stages", cta: "فتح المراحل" } : { tone: "wait", text: "ننتظر بدء المرحلة التالية من مقدم الخدمة." };

  const showDelivery = !!ws.startedAt || r.status === "completed";
  const showDisputes = disputes.length > 0 || (canParty && (allowDispute || allowComplaint));
  const terms = inForce?.terms;

  // ——— اللوحات ———
  const overview = (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-6">
        {next && <NextStep next={next} />}

        {/* التقدّم */}
        <div className="ies-card p-5" data-workspace-id={ws.id} data-request-status={r.status}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-bold text-charcoal">نسبة الإنجاز المعتمدة</p>
            <p className="text-3xl font-bold text-charcoal" data-testid="ws-progress">
              {progress}%
            </p>
          </div>
          <div className="mt-4 flex h-2.5 gap-1 overflow-hidden rounded-full" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="نسبة الإنجاز">
            {stages.length ? (
              stages.map((s) => <span key={s.id} className={`h-full rounded-full ${s.status === "approved" ? "bg-olive" : s.status === "submitted" ? "bg-khaki" : "bg-beige"}`} style={{ width: `${s.percent}%` }} />)
            ) : (
              <span className="h-full w-full rounded-full bg-beige" />
            )}
          </div>
          <p className="mt-3 text-xs leading-6 text-muted">تُحسب من نسب المراحل التي اعتمدها العميل فقط، كما حددها الاتفاق (النسخة {a.approvedVersion}).</p>
          {stages.length > 0 && <StageRail stages={stages} />}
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
          <p className="text-sm leading-7 text-muted">
            أذن العميل بالبدء في {fmtDateTime(ws.startAuthorizedAt)} · بدأ التنفيذ في {fmtDateTime(ws.startedAt)} على نسخة الاتفاق {ws.startedOnVersion}.
          </p>
        )}

        {/* آخر النشاطات */}
        {events.length > 0 && (
          <Section title="آخر النشاطات" id="recent-h" actions={<a href="#log" className="text-xs font-semibold text-gold-ink underline-offset-4 hover:underline">السجل الكامل</a>}>
            <ol className="space-y-3 text-sm">
              {events.slice(0, 4).map(({ e, actor }) => (
                <li key={e.id} className="flex gap-3">
                  <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-olive" />
                  <div className="min-w-0">
                    <p className="font-medium text-charcoal">{WS_EVENT_LABELS[e.action] ?? e.action}</p>
                    <p className="text-xs text-muted">
                      {SIDE_NAMES[e.side] ?? e.side}
                      {actor ? ` (${actor})` : ""} · {fmtDateTime(e.createdAt)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Section>
        )}
      </div>

      {/* ملخص الاتفاق */}
      <aside className="space-y-4 lg:self-start">
        <div className="ies-card p-5 text-sm">
          <p className="text-xs font-semibold text-muted">الاتفاق الساري</p>
          <p className="mt-1 font-bold text-charcoal">
            <span dir="ltr">{agreementNumber(a.number)}</span> · النسخة {a.approvedVersion}
          </p>
          <dl className="mt-4 space-y-3">
            <SumRow label="العميل" value={parties.client.name} />
            <SumRow label="مقدم الخدمة" value={parties.provider.name} />
            {terms && <SumRow label="القيمة الإجمالية" value={fmtIqd(terms.price)} />}
            {terms && <SumRow label="مدة التنفيذ" value={`${terms.durationDays} يوماً`} />}
            <SumRow label="التعديلات المتبقية" value={`${changesLeft} من ${included}`} />
          </dl>
          <Link href={`${base}/agreement`} className={`${btn.outline} mt-5 w-full justify-center`}>
            عرض الاتفاق
          </Link>
        </div>
      </aside>
    </div>
  );

  const stagesPanel = (
    <Section title={`مراحل التنفيذ (${stages.length})`} id="stages-h">
      {stages.length > 0 && (
        <div className="mb-6">
          <StageRail stages={stages} />
        </div>
      )}
      <ol className="space-y-4">
        {stages.map((s) => {
          const subs = submissions.filter((b) => b.stageId === s.id);
          const pendingSub = subs.find((b) => b.status === "pending");
          const sch = schedule.find((x) => x.position === s.position);
          return (
            <li key={s.id} className={`rounded-lg border border-line border-s-4 bg-white p-4 sm:p-5 ${STAGE_ACCENT[s.status] ?? "border-s-line"}`} data-testid={`stage-${s.position}`} data-stage-id={s.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${STAGE_DOT[s.status] ?? "bg-beige text-charcoal"}`}>{s.position + 1}</span>
                  <div className="min-w-0">
                    <p className="font-bold text-charcoal">{s.title}</p>
                    <p className="mt-0.5 text-sm text-muted">
                      {s.percent}% · {fmtIqd(s.amount)}
                    </p>
                  </div>
                </div>
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STAGE_PILL[s.status] ?? "border-line text-charcoal"}`} data-testid="stage-status">
                  {STAGE_STATUS_LABELS[s.status]}
                </span>
              </div>
              <p className="mt-2 text-xs leading-6 text-muted">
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
                  <ul className="space-y-3 border-t border-line pt-3 text-sm">
                    {subs.map((b) => (
                      <li key={b.id} className="rounded-md bg-surface-2 p-3" data-submission-id={b.id} data-status={b.status}>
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
  );

  const itemsPanel = (
    <Section title="طلبات التوضيح والتعديل" id="items-h">
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2 text-center sm:max-w-md">
          <Counter label="مشمولة في الاتفاق" value={included} />
          <Counter label="المستخدمة" value={ws.changeRequestsUsed} />
          <Counter label="المتبقية" value={<span data-testid="changes-left">{changesLeft}</span>} strong />
        </div>
        <p className="text-sm text-muted">
          التعديلات المشمولة في الاتفاق: {included} · المستخدم: {ws.changeRequestsUsed} · المتبقي: {changesLeft}. أي تعديل إضافي يحتاج نسخة جديدة من الاتفاق.
        </p>
        {side === "client" && canAct && <OpenWorkItem workspaceId={ws.id} stages={options} changesLeft={changesLeft} started={!!ws.startedAt} accept={accept} />}
        {items.length === 0 ? (
          <p className="text-sm text-muted">لا توجد طلبات.</p>
        ) : (
          <ul className="space-y-3">
            {items.map((it) => (
              <li key={it.id} className="rounded-lg border border-line bg-white p-4 text-sm" data-testid="work-item" data-item-id={it.id} data-status={it.status}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-charcoal">
                    {ITEM_KIND_LABELS[it.kind]}
                    {it.stageId && <span className="font-normal text-muted"> · {stageLabel(it.stageId)}</span>}
                  </p>
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ITEM_PILL[it.status] ?? "border-line text-muted"}`}>{ITEM_STATUS_LABELS[it.status]}</span>
                </div>
                <p className="mt-2 whitespace-pre-line text-charcoal">{it.body}</p>
                <p className="text-xs text-muted">{fmtDateTime(it.createdAt)}</p>
                <FileLinks files={filesOf((f) => f.requestItemId === it.id && f.side === "client")} />
                {it.response && (
                  <div className="mt-3 rounded-md border-s-2 border-olive bg-surface-2 p-3">
                    <p className="text-xs text-muted">رد مقدم الخدمة · {fmtDateTime(it.respondedAt)}</p>
                    <p className="whitespace-pre-line">{it.response}</p>
                    <FileLinks files={filesOf((f) => f.requestItemId === it.id && f.side === "provider")} />
                  </div>
                )}
                {it.rejections > 0 && <p className="mt-2 text-xs text-muted">أعاد العميل فتحه {it.rejections} مرة (التفاصيل في السجل الزمني).</p>}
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
  );

  const deliveryPanel = (
    <div className="space-y-6">
      {ws.startedAt && (
        <Section title="التسليم النهائي" id="final-h">
          <div className="space-y-4">
            <p className="text-sm text-muted">
              التسليم النهائي إجراء رسمي من مقدم الخدمة بعد اعتماد كل المراحل. يقبله العميل فيكتمل الطلب، أو يطلب تعديلاً ضمن التعديلات المشمولة في الاتفاق (المتبقي: {changesLeft}).
            </p>
            {side === "provider" && canAct && (r.status === "in_progress" || r.status === "revision_requested") &&
              (blockers.length ? (
                <ul className="list-disc space-y-1 rounded-lg bg-warn-soft p-4 pr-8 text-sm text-warn" data-testid="final-blockers">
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
                  <li key={b.id} className={`rounded-lg border border-line border-s-4 bg-white p-4 ${b.status === "approved" ? "border-s-ok" : b.status === "pending" ? "border-s-khaki" : "border-s-danger"}`} data-final-id={b.id} data-status={b.status}>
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
    </div>
  );

  const disputesPanel = (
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
              <li key={d.id} className={`rounded-lg border border-line border-s-4 bg-white p-4 text-sm ${active ? "border-s-danger" : "border-s-line"}`} data-dispute-id={d.id} data-status={d.status} data-kind={d.kind}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-charcoal">
                    <span dir="ltr">{disputeNumber(d.number)}</span> · {DISPUTE_KIND_LABELS[d.kind]} · {DISPUTE_CATEGORIES[d.category] ?? d.category}
                  </p>
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${active ? "border-danger/30 bg-danger-soft text-danger" : "border-line text-muted"}`}>{DISPUTE_STATUS_LABELS[d.status]}</span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  فتحه {SIDE_NAMES[d.openedSide]} · {fmtDateTime(d.createdAt)}
                </p>
                <p className="mt-2 whitespace-pre-line text-charcoal">{d.description}</p>
                {d.desiredOutcome && <p className="mt-1 text-muted">الحل المطلوب: {d.desiredOutcome}</p>}
                <FileLinks files={filesOf((f) => f.disputeId === d.id && f.uploadedBy === d.openedBy && f.createdAt <= d.createdAt)} />
                {msgs.length > 0 && (
                  <ol className="mt-3 space-y-2 border-t border-line pt-3">
                    {msgs.map(({ m, author }) => (
                      <li key={m.id} className="rounded-md border-s-2 border-olive bg-surface-2 p-3">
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
                  <p className="mt-3 border-t border-line pt-3" data-testid="dispute-resolution">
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
                  <div className="mt-3 space-y-3 border-t border-line pt-3">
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
  );

  const chatPanel = (
    <Section title="المحادثة" id="chat-h">
      {thread.length === 0 ? (
        <p className="text-sm text-muted">لا توجد رسائل بعد.</p>
      ) : (
        <ol className="max-h-[32rem] space-y-3 overflow-y-auto rounded-lg bg-surface-2 p-3" data-testid="ws-thread">
          {thread.map(({ msg, sender }) => (
            <li key={msg.id} className={`max-w-[85%] rounded-xl border p-3 text-sm leading-7 ${msg.side === side ? "ms-auto border-khaki/50 bg-gold-soft" : "border-line bg-white"}`}>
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
      {canAct && (
        <div className="mt-4">
          <MessageComposer workspaceId={ws.id} stages={options} accept={accept} />
        </div>
      )}
    </Section>
  );

  const filesPanel = (
    <Section title={`الملفات (${files.length})`} id="files-h">
      <div className="space-y-4">
        {canAct && <WorkspaceUploader workspaceId={ws.id} stages={options} accept={accept} hint={hint} />}
        {files.length === 0 ? (
          <p className="text-sm text-muted">لا توجد ملفات بعد.</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-white text-sm" data-testid="ws-files">
            {files.map(({ f, uploader }) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 p-3" data-file-id={f.id}>
                <FileText aria-hidden className="size-4 shrink-0 text-gold-ink" />
                <a href={`/api/workspace/files/${f.id}`} className="font-medium text-charcoal underline-offset-4 hover:underline" dir="auto">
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
  );

  const paymentsPanel = (
    <Section title="جدول الدفعات التقديري" id="schedule-h">
      <p className="mb-4 text-sm text-muted">من النسخة السارية للاتفاق. تقديري فقط — لا يمثل مبلغاً محصّلاً أو مستحقاً أو مدفوعاً، ولا توجد بوابة دفع مفعّلة.</p>
      <div tabIndex={0} role="region" aria-label="جدول الدفعات التقديري" className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[28rem] text-sm">
          <thead className="bg-surface-2">
            <tr className="border-b border-line text-right text-muted">
              <th className="px-4 py-2.5 font-medium">المرحلة</th>
              <th className="px-4 py-2.5 font-medium">النسبة</th>
              <th className="px-4 py-2.5 font-medium">القيمة</th>
              {side === "provider" && <th className="px-4 py-2.5 font-medium">العمولة</th>}
              {side === "provider" && <th className="px-4 py-2.5 font-medium">صافي مقدم الخدمة</th>}
            </tr>
          </thead>
          <tbody className="bg-white">
            {schedule.map((x) => (
              <tr key={x.id} className="border-b border-line last:border-0">
                <td className="px-4 py-2.5">{x.title}</td>
                <td className="px-4 py-2.5">{x.percent}%</td>
                <td className="px-4 py-2.5">{fmtIqd(x.gross)}</td>
                {side === "provider" && <td className="px-4 py-2.5">{fmtIqd(x.commission)}</td>}
                {side === "provider" && <td className="px-4 py-2.5">{fmtIqd(x.providerNet)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );

  const logPanel = (
    <Section title="السجل الزمني" id="log-h">
      <ol className="relative space-y-4 border-s border-line ps-5 text-sm" data-testid="ws-timeline">
        {events.map(({ e, actor }) => (
          <li key={e.id} className="relative">
            <span aria-hidden className="absolute -start-[1.6rem] top-1.5 size-2.5 rounded-full border-2 border-white bg-olive ring-1 ring-line" />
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
    </Section>
  );

  const stagesAlert = (side === "client" && canAct && !!pendingSubStage) || (side === "provider" && canAct && (!!inProgStage || (!!ws.startedAt && stages.some((s) => s.status === "pending") && !inProgStage && !pendingSubStage)));
  const itemsAlert = canAct && ((side === "provider" && openItems > 0) || (side === "client" && answeredItems > 0));
  const deliveryAlert = (side === "client" && canAct && !!pendingFinal) || (r.status === "completed" && !myReview && canParty);
  const tabs: TabDef[] = [
    { id: "overview", label: "نظرة عامة", panel: overview },
    { id: "stages", label: "المراحل", count: stages.length, alert: stagesAlert ? "action" : undefined, panel: stagesPanel },
    { id: "items", label: "التوضيح والتعديل", count: items.length, alert: itemsAlert ? "action" : undefined, panel: itemsPanel },
    ...(showDelivery ? [{ id: "delivery", label: r.status === "completed" ? "التسليم والتقييم" : "التسليم النهائي", alert: deliveryAlert ? ("action" as const) : undefined, panel: deliveryPanel }] : []),
    ...(showDisputes ? [{ id: "disputes", label: "النزاعات", count: disputes.length, alert: activeDispute ? ("danger" as const) : undefined, panel: disputesPanel }] : []),
    { id: "chat", label: "المحادثة", count: thread.length, panel: chatPanel },
    { id: "files", label: "الملفات", count: files.length, panel: filesPanel },
    { id: "payments", label: "الدفعات", panel: paymentsPanel },
    { id: "log", label: "السجل", count: events.length, panel: logPanel },
  ];

  return (
    <>
      {header}
      <div className="mx-auto max-w-7xl px-5 pb-12 pt-6 sm:px-6">
        {/* تنبيهات دائمة فوق التبويبات */}
        <div className="mb-5 space-y-3">
          <Note>الدفع الإلكتروني غير مفعّل في المنصة حالياً: لا تُحصَّل أي مبالغ عبر المنصة، ولا يُسجَّل الطلب مدفوعاً، والمبالغ المعروضة تقديرية من الاتفاق.</Note>
          {r.status === "completed" && (
            <Note tone="ok">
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
        </div>
        <Tabs tabs={tabs} label="أقسام مساحة العمل" />
      </div>
    </>
  );
}

const STAGE_ACCENT: Record<string, string> = { approved: "border-s-ok", submitted: "border-s-khaki", in_progress: "border-s-info", pending: "border-s-line", superseded: "border-s-line opacity-70" };
const STAGE_DOT: Record<string, string> = { approved: "bg-ok text-white", submitted: "bg-khaki text-charcoal", in_progress: "bg-info text-white", pending: "bg-beige text-charcoal", superseded: "bg-beige text-muted" };
const STAGE_PILL: Record<string, string> = {
  approved: "border-ok/30 bg-ok-soft text-ok",
  submitted: "border-warn/30 bg-warn-soft text-warn",
  in_progress: "border-info/30 bg-info-soft text-info",
  pending: "border-line bg-white text-muted",
  superseded: "border-line bg-white text-muted",
};
const ITEM_PILL: Record<string, string> = { open: "border-warn/30 bg-warn-soft text-warn", answered: "border-info/30 bg-info-soft text-info", accepted: "border-ok/30 bg-ok-soft text-ok", withdrawn: "border-line text-muted" };

/** شريط مراحل مرئي (للعرض فقط) */
function StageRail({ stages }: { stages: { id: string; position: number; title: string; percent: number; status: string }[] }) {
  return (
    <ol className="mt-5 grid gap-3 sm:grid-flow-col sm:auto-cols-fr" aria-label="المراحل">
      {stages.map((s) => (
        <li key={s.id} className="flex items-center gap-3 sm:flex-col sm:items-start sm:gap-2">
          <span className={`h-1.5 w-10 shrink-0 rounded-full sm:w-full ${s.status === "approved" ? "bg-olive" : s.status === "submitted" ? "bg-khaki" : s.status === "in_progress" ? "bg-info" : "bg-beige"}`} />
          <span className="min-w-0 text-xs leading-5">
            <a href="#stages" className="font-semibold text-charcoal hover:text-gold-ink">
              {s.position + 1}. {s.title}
            </a>
            <span className="block text-muted">
              {s.percent}% · {STAGE_SHORT[s.status] ?? ""}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
const STAGE_SHORT: Record<string, string> = { approved: "معتمدة", submitted: "مسلّمة", in_progress: "جارية", pending: "لم تبدأ", superseded: "مستبدلة" };

function NextStep({ next }: { next: { text: string; tab?: string; cta?: string; tone?: "danger" | "ok" | "action" | "wait" } }) {
  const tone = {
    danger: "border-danger/30 bg-danger-soft",
    ok: "border-ok/30 bg-ok-soft",
    action: "border-khaki bg-gold-soft",
    wait: "border-line bg-white",
  }[next.tone ?? "wait"];
  const Icon = next.tone === "danger" ? AlertTriangle : next.tone === "ok" ? CheckCircle2 : next.tone === "action" ? ArrowLeftCircle : Hourglass;
  return (
    <div className={`flex flex-col gap-4 rounded-lg border p-5 sm:flex-row sm:items-center sm:justify-between ${tone}`} data-testid="ws-next">
      <div className="flex items-start gap-3">
        <Icon aria-hidden className={`mt-0.5 size-5 shrink-0 ${next.tone === "danger" ? "text-danger" : next.tone === "ok" ? "text-ok" : "text-gold-ink"}`} />
        <div>
          <p className="text-xs font-semibold text-muted">{next.tone === "wait" || next.tone === "ok" ? "الحالة الآن" : "المطلوب الآن"}</p>
          <p className="mt-1 font-semibold leading-7 text-charcoal">{next.text}</p>
        </div>
      </div>
      {next.tab && next.cta && (
        <a href={`#${next.tab}`} className={`${next.tone === "action" || next.tone === "danger" ? btn.primary : btn.outline} shrink-0 justify-center`}>
          {next.cta}
        </a>
      )}
    </div>
  );
}

function Counter({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className={`rounded-lg border p-3 ${strong ? "border-khaki bg-gold-soft" : "border-line bg-white"}`}>
      <p className="text-xl font-bold text-charcoal">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

function SumRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2 last:border-0 last:pb-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-end font-semibold text-charcoal">{value}</dd>
    </div>
  );
}

function FileLinks({ files }: { files: { f: WsFile }[] }) {
  if (!files.length) return null;
  return (
    <ul className="mt-1 flex flex-wrap gap-2">
      {files.map(({ f }) => (
        <li key={f.id}>
          <a href={`/api/workspace/files/${f.id}`} className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-0.5 text-xs text-charcoal transition-colors hover:border-primary">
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

function Note({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "danger" | "ok" }) {
  const cls = { info: "border-info/25 bg-info-soft text-info", danger: "border-danger/30 bg-danger-soft text-danger", ok: "border-ok/30 bg-ok-soft text-ok" }[tone];
  return (
    <div role="status" className={`flex gap-2 border p-4 text-sm leading-7 ${cls} rounded-lg`}>
      <Info aria-hidden className="mt-1 size-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}
