import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { CheckCircle2, Download, FileSpreadsheet, FileText, Pencil, Printer } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import StatusBadge from "@/components/ui/StatusBadge";
import FormSummary, { type SummaryFile } from "@/components/requests/FormSummary";
import DrawingCoverage from "@/components/takeoff/DrawingCoverage";
import MessagesPanel, { type MessageView } from "@/components/requests/MessagesPanel";
import DeliverableWorkspace from "@/components/requests/DeliverableWorkspace";
import BoqEditor from "@/components/requests/BoqEditor";
import ReviewCommentsEditor from "@/components/requests/ReviewCommentsEditor";
import {
  AssignForm,
  CancelRequest,
  DeliveryDecision,
  QaForm,
  QuoteDecision,
  QuoteForm,
  ReleaseButton,
  RequestInfoForm,
  StartReviewButton,
} from "@/components/requests/ActionPanels";
import { requireUser } from "@/lib/auth/session";
import { ActionError, loadRequest, usersByIds } from "@/lib/requests/core";
import {
  engineersList,
  quantityItemsOf,
  requestDeliverables,
  requestFiles,
  requestMessages,
  requestQuotes,
  requestTimeline,
  reviewCommentsOf,
} from "@/lib/requests/queries";
import { canTransition, statusLabels } from "@/lib/requests/status";
import { designStageLabel, designStageOf, REVIEW_STARTED, type DesignStage } from "@/lib/requests/design-stages";
import { DesignStageBadge, DesignStageTracker } from "@/components/requests/DesignStages";
import { designTypeOf } from "@/lib/services/design-types";
import { deliverableStatusLabel } from "@/lib/requests/review-labels";
import { serviceForms, isServiceSlug } from "@/lib/services/registry";
import { getService } from "@/lib/data/services";
import { formatLocal } from "@/lib/auth/phone";
import { fmtDate, fmtDateTime, fmtIqd, roleLabels } from "@/lib/format";
import { btn, card } from "@/components/ui/controls";
import type { ServiceRequest } from "@/lib/db/schema";

export const metadata: Metadata = { title: "تفاصيل الطلب", robots: { index: false } };

const CLIENT_OUTPUT_STATUSES = ["delivered", "completed", "revision_requested"];
const WORK_STATUSES = ["in_progress", "revision_requested"];

export default function RequestPage({ params, searchParams }: PageProps<"/requests/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-6 py-16">
          <Loading />
        </div>
      }
    >
      <RequestContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function RequestContent({ params, searchParams }: PageProps<"/requests/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser(undefined, `/requests/${id}`);
  let req: ServiceRequest;
  try {
    req = await loadRequest(user, id);
  } catch (e) {
    if (e instanceof ActionError) notFound();
    throw e;
  }
  if (!isServiceSlug(req.serviceCode)) notFound();

  const staff = user.role !== "client";
  const isOwner = req.clientId === user.id;
  const service = getService(req.serviceCode)!;
  const form = serviceForms[req.serviceCode].form;

  const [files, timeline, messages, quotes, deliverables, people] = await Promise.all([
    requestFiles(req.id),
    requestTimeline(req.id, staff),
    requestMessages(req.id, staff),
    requestQuotes(req.id),
    requestDeliverables(req.id),
    usersByIds([req.clientId, req.engineerId].filter(Boolean) as string[]),
  ]);
  const client = people.get(req.clientId);
  const engineer = req.engineerId ? people.get(req.engineerId) : null;

  /* المرفقات المدخلة مجمّعة حسب الخانة */
  const inputFiles: Record<string, SummaryFile[]> = {};
  for (const f of files.filter((f) => f.category === "input")) (inputFiles[f.slotKey] ??= []).push({ versionId: f.versionId, name: f.name, size: f.size });

  /* المخرجات المرئية لهذا المستخدم */
  const visibleDeliverables = deliverables.filter((d) => staff || ["released", "accepted", "revision_requested"].includes(d.status));
  const filesOf = (deliverableId: string) => files.filter((f) => f.deliverableId === deliverableId);

  const showOutputs = staff || CLIENT_OUTPUT_STATUSES.includes(req.status);
  const canEditOutputs = staff && WORK_STATUSES.includes(req.status) && (user.role === "admin" || req.engineerId === user.id);
  const [items, comments] = await Promise.all([
    req.serviceCode === "quantities" && showOutputs ? quantityItemsOf(req.id) : Promise.resolve([]),
    req.serviceCode === "design-review" && showOutputs ? reviewCommentsOf(req.id) : Promise.resolve([]),
  ]);

  const activeQuote = quotes.find((q) => q.status === "sent");
  const acceptedQuote = quotes.find((q) => q.status === "accepted");
  const lastInfoEvent = timeline.find((t) => t.e.toStatus === "info_required");
  const pendingQa = deliverables.find((d) => d.status === "qa_pending");
  const approved = deliverables.find((d) => d.status === "draft" && d.qaAt);
  const openDeliverable = deliverables.find((d) => d.status === "returned" || (d.status === "draft" && !d.qaAt));

  /* مراحل طلب التصميم */
  const isDesign = req.serviceCode === "design-request";
  const reviewStarted = timeline.some((t) => t.e.type === REVIEW_STARTED);
  const stage = isDesign ? designStageOf(req.status, reviewStarted) : null;
  const visited = new Set<DesignStage>([
    ...(timeline.some((t) => t.e.toStatus === "info_required") ? (["info"] as const) : []),
    ...(timeline.some((t) => t.e.toStatus === "revision_requested") ? (["revision"] as const) : []),
  ]);
  const designType = isDesign ? designTypeOf(req.formData.design_type) : undefined;

  const msgViews: MessageView[] = messages.map((m) => ({
    id: m.m.id,
    body: m.m.body,
    sender: m.m.senderId === user.id ? "أنت" : m.role === "client" ? (m.sender ?? "العميل") : staff ? (m.sender ?? "فريق المنصة") : "فريق المنصة",
    mine: m.m.senderId === user.id,
    internal: m.m.visibility === "internal",
    at: fmtDateTime(m.m.createdAt),
    roleLabel: roleLabels[m.role],
  }));

  /* ───── المطلوب الآن ───── */
  const actions: { title: string; body: ReactNode }[] = [];

  if (isOwner) {
    if (req.status === "draft") {
      actions.push({
        title: "الطلب مسودة لم تُرسل بعد",
        body: (
          <Link href={`/requests/new/${req.serviceCode}?id=${req.id}`} className={btn.primary}>
            <Pencil aria-hidden className="size-4" /> أكمل الطلب وأرسله
          </Link>
        ),
      });
    }
    if (req.status === "info_required") {
      actions.push({
        title: "مطلوب منك استكمال بيانات",
        body: (
          <div>
            {lastInfoEvent?.e.message && <p className="mb-4 whitespace-pre-line border-s-2 border-ies-gold bg-sand p-4 text-sm leading-7">{lastInfoEvent.e.message}</p>}
            <Link href={`/requests/new/${req.serviceCode}?id=${req.id}`} className={btn.primary}>
              <Pencil aria-hidden className="size-4" /> استكمال البيانات وإعادة الإرسال
            </Link>
          </div>
        ),
      });
    }
    if (req.status === "pending_client_approval" && activeQuote) {
      const expired = activeQuote.validUntil && activeQuote.validUntil < new Date();
      actions.push({
        title: "عرض السعر بانتظار موافقتك",
        body: (
          <div>
            <QuoteCard quote={activeQuote} />
            {expired ? (
              <p className="mt-4 text-sm text-danger">انتهت صلاحية هذا العرض. راسل الفريق لطلب عرض محدّث.</p>
            ) : (
              <div className="mt-5">
                <QuoteDecision quoteId={activeQuote.id} />
              </div>
            )}
            <p className="mt-4 text-xs leading-6 text-muted">الدفع يتم خارج المنصة حالياً وفق ما يتفق عليه مع الفريق بعد الموافقة.</p>
          </div>
        ),
      });
    }
    if (req.status === "delivered") {
      actions.push({
        title: "تم تسليم المخرجات — راجعها واعتمدها",
        body: (
          <div>
            <p className="mb-4 text-sm leading-7 text-muted">حمّل الملفات من قسم المخرجات أدناه. عند الاعتماد يُغلق الطلب، أو اطلب تعديلاً مع توضيح الملاحظات.</p>
            <DeliveryDecision requestId={req.id} />
          </div>
        ),
      });
    }
  }

  if (user.role === "admin") {
    if (isDesign && req.status === "pending_screening" && !reviewStarted) {
      actions.push({ title: "طلب جديد — ابدأ المراجعة", body: <StartReviewButton requestId={req.id} /> });
    }
    if (["pending_screening", "pending_quote"].includes(req.status) && !(isDesign && req.status === "pending_screening" && !reviewStarted)) {
      actions.push({ title: "إرسال عرض السعر", body: <QuoteForm requestId={req.id} /> });
      actions.push({ title: "طلب استكمال من العميل", body: <RequestInfoForm requestId={req.id} /> });
    }
    if (req.status === "pending_client_approval" && activeQuote) {
      actions.push({ title: "عرض السعر المرسل", body: <QuoteCard quote={activeQuote} /> });
    }
    if (["assigning", "in_progress", "revision_requested", "pending_qa"].includes(req.status)) {
      const engineers = await engineersList();
      actions.push({
        title: req.status === "assigning" ? "تعيين المهندس المسؤول" : "إعادة التعيين",
        body: (
          <AssignForm
            requestId={req.id}
            engineers={engineers}
            current={req.engineerId}
            currentDue={req.dueDate ? new Date(req.dueDate).toISOString().slice(0, 10) : null}
          />
        ),
      });
    }
    if (req.status === "pending_qa" && pendingQa) {
      actions.push({
        title: `مراجعة الجودة — الإصدار ${pendingQa.version}`,
        body: (
          <div>
            {pendingQa.note && <p className="mb-4 border-s-2 border-ies-gold bg-sand p-3 text-sm">ملاحظة المهندس: {pendingQa.note}</p>}
            <p className="mb-4 text-sm text-muted">راجع ملفات الإصدار والبنود/الملاحظات في قسم المخرجات أدناه قبل القرار.</p>
            <QaForm deliverableId={pendingQa.id} />
          </div>
        ),
      });
    }
    if (req.status === "ready_for_delivery" && approved) {
      actions.push({ title: `الإصدار ${approved.version} معتمد — جاهز للتسليم`, body: <ReleaseButton requestId={req.id} /> });
    }
  }

  if (canEditOutputs) {
    const hint =
      req.serviceCode === "quantities"
        ? "أدخل بنود جدول الكميات أدناه؛ يمكن إرفاق ملفات داعمة (مخططات قياس، ملف Excel مفصّل). يُصدَّر الجدول إلى Excel تلقائياً."
        : req.serviceCode === "design-review"
          ? "سجّل ملاحظات المراجعة أدناه؛ يُولَّد تقرير قابل للطباعة منها. أرفق أي لوحات مؤشَّر عليها."
          : "أرفق ملفات المخرجات النهائية (PDF / DWG / Excel / Word).";
    actions.push({
      title: openDeliverable ? `إعداد المخرجات — الإصدار ${openDeliverable.version}` : "إعداد المخرجات",
      body: (
        <DeliverableWorkspace
          key={openDeliverable?.id ?? "none"}
          requestId={req.id}
          open={openDeliverable ? { id: openDeliverable.id, version: openDeliverable.version, status: openDeliverable.status, qaNote: openDeliverable.qaNote } : null}
          files={(openDeliverable ? filesOf(openDeliverable.id) : []).map((f) => ({
            key: f.documentId,
            documentId: f.documentId,
            versionId: f.versionId,
            name: f.name,
            size: f.size,
            status: "ready" as const,
          }))}
          hint={hint}
        />
      ),
    });
  }

  const canCancel = canTransition(req.status, "cancelled", user.role) && (user.role === "admin" || isOwner);
  const hasExport = req.serviceCode === "quantities" && items.length > 0;
  const hasReport = req.serviceCode === "design-review" && comments.length > 0;

  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span>{req.number ?? "مسودة طلب"}</span>
            {stage ? <DesignStageBadge stage={stage} /> : <StatusBadge status={req.status} />}
          </span>
        }
        description={
          <>
            <span className="font-semibold text-charcoal">{service.title}</span>
            {req.title ? ` — ${req.title}` : ""}
          </>
        }
        crumbs={[
          { label: staff ? (user.role === "admin" ? "المسار السابق (فريق المنصة)" : "مهامي") : "طلباتي السابقة", href: user.role === "admin" ? "/admin/legacy-requests" : user.role === "engineer" ? "/engineer" : "/dashboard" },
          { label: req.number ?? "مسودة" },
        ]}
      />

      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-8">
          {sp.sent === "1" && req.number && (
            <div role="status" className="flex items-start gap-3 border border-ies-gold/50 bg-ies-gold/10 p-5 rounded-lg">
              <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-gold-ink" />
              <div className="text-sm leading-7">
                <p className="font-bold text-charcoal">تم استلام طلبك برقم {req.number}</p>
                <p className="text-muted">سيراجع الفريق الطلب والمرفقات ويرسل لك عرض السعر أو أي استفسار. ستصلك الإشعارات هنا في المنصة.</p>
              </div>
            </div>
          )}

          {stage && (
            <Panel title={`مرحلة الطلب: ${designStageLabel(stage)}`}>
              <DesignStageTracker stage={stage} visited={visited} />
            </Panel>
          )}

          {actions.map((a, i) => (
            <Panel key={i} title={a.title} highlight>
              {a.body}
            </Panel>
          ))}

          {showOutputs && (req.serviceCode === "quantities" || req.serviceCode === "design-review" || visibleDeliverables.length > 0) && (
            <Panel
              title="المخرجات"
              actions={
                <>
                  {hasExport && (
                    <a href={`/api/requests/${req.id}/boq`} className={`${btn.outline} px-3 py-1.5 text-xs`}>
                      <FileSpreadsheet aria-hidden className="size-4" /> تصدير Excel
                    </a>
                  )}
                  {(hasExport || hasReport) && (
                    <Link href={`/requests/${req.id}/report`} className={`${btn.outline} px-3 py-1.5 text-xs`}>
                      <Printer aria-hidden className="size-4" /> تقرير للطباعة / PDF
                    </Link>
                  )}
                </>
              }
            >
              <div className="space-y-8">
                {req.serviceCode === "quantities" && (
                  <div>
                    <h3 className="mb-3 text-sm font-semibold text-charcoal">جدول الكميات</h3>
                    <BoqEditor
                      requestId={req.id}
                      editable={canEditOutputs}
                      rows={items.map((i) => ({
                        id: i.id,
                        itemNo: i.itemNo,
                        description: i.description,
                        unit: i.unit,
                        quantity: i.quantity,
                        location: i.location,
                        drawingRef: i.drawingRef,
                        measurementBasis: i.measurementBasis,
                        assumptions: i.assumptions,
                        notes: i.notes,
                        wastePct: i.wastePct,
                        unitPrice: staff ? i.unitPrice : null,
                      }))}
                    />
                  </div>
                )}
                {req.serviceCode === "design-review" && (
                  <div>
                    <h3 className="mb-3 text-sm font-semibold text-charcoal">ملاحظات المراجعة</h3>
                    <ReviewCommentsEditor requestId={req.id} editable={canEditOutputs} rows={comments} />
                  </div>
                )}
                {visibleDeliverables.length > 0 && (
                  <div>
                    <h3 className="mb-3 text-sm font-semibold text-charcoal">إصدارات المخرجات</h3>
                    <ul className="space-y-3">
                      {visibleDeliverables.map((d) => {
                        const df = filesOf(d.id);
                        return (
                          <li key={d.id} className="border border-line p-4 rounded-lg">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                              <span className="font-bold text-charcoal">الإصدار {d.version}</span>
                              <span className="text-xs text-muted">{deliverableStatusLabel(d.status, d.qaAt)}</span>
                            </div>
                            {staff && d.qaNote && <p className="mt-2 text-xs text-muted">ملاحظة الجودة: {d.qaNote}</p>}
                            {d.clientFeedback && <p className="mt-2 text-xs text-charcoal">ملاحظات العميل: {d.clientFeedback}</p>}
                            {df.length > 0 ? (
                              <ul className="mt-3 space-y-1.5">
                                {df.map((f) => (
                                  <li key={f.versionId}>
                                    <a href={`/api/files/${f.versionId}`} className="flex items-center gap-2 text-sm text-charcoal hover:text-gold-ink">
                                      <Download aria-hidden className="size-4 shrink-0" />
                                      <span className="truncate" dir="auto">
                                        {f.name}
                                      </span>
                                    </a>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="mt-2 text-xs text-muted">لا ملفات مرفقة بهذا الإصدار.</p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
              <p className="mt-6 border-t border-line pt-4 text-xs leading-6 text-muted">
                المخرجات مُعدّة وفق المعلومات والمخططات المقدّمة؛ الكميات والملاحظات تقديرية هندسياً ولا تُغني عن التحقق الميداني والمطابقة مع المخططات المعتمدة.
              </p>
            </Panel>
          )}

          <Panel title={isDesign && staff ? "المراسلات وملاحظات فريق المنصة" : "المراسلات"}>
            <MessagesPanel
              requestId={req.id}
              messages={msgViews}
              canInternal={staff}
              disabled={req.status === "draft" ? "تتاح المراسلة بعد إرسال الطلب." : req.status === "cancelled" ? "الطلب ملغى." : undefined}
            />
          </Panel>

          {req.serviceCode === "quantities" && Array.isArray(req.formData.floor_list) && (
            <Panel title="المخططات وأثرها على الحصر">
              <p className="mb-4 text-sm text-muted">
                إجمالي مساحة البناء (محسوب من الطوابق):{" "}
                <strong className="text-charcoal tabular-nums">
                  {(req.formData.floor_list as { area?: unknown }[]).reduce((s, f) => s + (Number(f?.area) || 0), 0).toLocaleString("en-US")}
                </strong>{" "}
                م²
              </p>
              <DrawingCoverage counts={Object.fromEntries(Object.entries(inputFiles).map(([k, v]) => [k, v.length]))} groups={req.formData.groups} />
            </Panel>
          )}

          <Panel title="بيانات الطلب">
            <FormSummary form={form} data={req.formData} files={inputFiles} downloadable showLegacy={staff} />
          </Panel>
        </div>

        <aside className="space-y-6">
          <Panel title="ملخص">
            <dl className="space-y-3 text-sm">
              {stage ? <Row label="المرحلة" value={designStageLabel(stage)} /> : <Row label="الحالة" value={statusLabels[req.status]} />}
              {staff && stage && <Row label="الحالة الداخلية" value={statusLabels[req.status]} />}
              <Row label="الخدمة" value={service.title} />
              {designType && <Row label="نوع التصميم" value={req.formData.facade_scope === "facade_only" ? "تصميم واجهة فقط" : designType.label} />}
              {req.governorate && <Row label="المحافظة" value={req.governorate} />}
              {staff && client && <Row label="العميل" value={`${client.fullName ?? "—"} · ${formatLocal(client.phone)}`} />}
              {engineer && <Row label="المهندس" value={staff ? (engineer.fullName ?? formatLocal(engineer.phone)) : "تم التعيين"} />}
              {req.dueDate && <Row label="موعد التسليم" value={fmtDate(req.dueDate)} />}
              {acceptedQuote && <Row label="السعر المتفق عليه" value={fmtIqd(acceptedQuote.amountIqd)} />}
              <Row label="تاريخ الإرسال" value={fmtDateTime(req.submittedAt)} />
              {req.completedAt && <Row label="تاريخ الإغلاق" value={fmtDateTime(req.completedAt)} />}
              {req.cancelledReason && <Row label="سبب الإلغاء" value={req.cancelledReason} />}
            </dl>
            {canCancel && (
              <div className="mt-5 border-t border-line pt-4">
                <CancelRequest requestId={req.id} requireReason={user.role === "admin"} />
              </div>
            )}
          </Panel>

          {staff && quotes.length > 0 && (
            <Panel title="سجل عروض الأسعار">
              <ul className="space-y-3 text-sm">
                {quotes.map((q) => (
                  <li key={q.id} className="border-b border-line pb-3 last:border-0">
                    <p className="font-semibold text-charcoal">{fmtIqd(q.amountIqd)}</p>
                    <p className="text-xs text-muted">
                      {q.durationDays} يوم · {{ sent: "مرسل", accepted: "مقبول", rejected: "مرفوض", withdrawn: "مسحوب" }[q.status]} · {fmtDate(q.createdAt)}
                    </p>
                    {q.decisionNote && <p className="mt-1 text-xs text-charcoal">ملاحظة العميل: {q.decisionNote}</p>}
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          <Panel title={isDesign ? "سجل التواصل والتحديثات" : "سجل الطلب"}>
            {timeline.length === 0 ? (
              <p className="text-sm text-muted">لا أحداث بعد.</p>
            ) : (
              <ol className="relative space-y-5 border-s border-line ps-5">
                {timeline.map((t) => (
                  <li key={t.e.id} className="relative">
                    <span aria-hidden className={`absolute -start-[25px] top-1.5 size-2 ${t.e.visibleToClient ? "bg-ies-gold" : "bg-primary/30"}`} />
                    <p className="text-sm font-semibold text-charcoal">
                      {t.e.toStatus
                        ? isDesign && t.e.toStatus !== "submitted" && designStageOf(t.e.toStatus, false)
                          ? designStageLabel(designStageOf(t.e.toStatus, false)!)
                          : statusLabels[t.e.toStatus]
                        : t.e.type === REVIEW_STARTED
                          ? "قيد المراجعة"
                          : t.e.type === "reassigned"
                            ? "تحديث التعيين"
                            : "حدث"}
                      {staff && !t.e.visibleToClient && <span className="ms-2 text-xs font-normal text-muted">(داخلي)</span>}
                    </p>
                    {t.e.message && <p className="mt-1 whitespace-pre-line text-xs leading-6 text-muted">{t.e.message}</p>}
                    <p className="mt-1 text-xs text-gray">
                      {fmtDateTime(t.e.createdAt)}
                      {staff && t.actor ? ` · ${t.actor}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}

function Panel({ title, children, highlight, actions }: { title: string; children: ReactNode; highlight?: boolean; actions?: ReactNode }) {
  return (
    <section className={`${card} ${highlight ? "border-t-2 border-t-gold" : ""}`}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <h2 className="text-sm font-semibold text-primary">{title}</h2>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="text-end font-medium text-charcoal">{value}</dd>
    </div>
  );
}

function QuoteCard({ quote }: { quote: { amountIqd: number; durationDays: number; note: string | null; validUntil: Date | null } }) {
  return (
    <div className="grid gap-4 border border-line bg-sand/50 p-5 sm:grid-cols-3 rounded-lg">
      <div>
        <p className="text-xs text-muted">المبلغ</p>
        <p className="mt-1 text-xl font-bold text-charcoal">{fmtIqd(quote.amountIqd)}</p>
      </div>
      <div>
        <p className="text-xs text-muted">مدة الإنجاز</p>
        <p className="mt-1 text-xl font-bold text-charcoal">{quote.durationDays} يوم</p>
      </div>
      <div>
        <p className="text-xs text-muted">صالح حتى</p>
        <p className="mt-1 text-sm font-semibold text-charcoal">{fmtDate(quote.validUntil)}</p>
      </div>
      {quote.note && (
        <div className="sm:col-span-3">
          <p className="text-xs text-muted">نطاق العرض</p>
          <p className="mt-1 whitespace-pre-line text-sm leading-7 text-charcoal">{quote.note}</p>
        </div>
      )}
      <p className="flex items-center gap-1.5 text-xs text-muted sm:col-span-3">
        <FileText aria-hidden className="size-3.5" /> الأسعار بالدينار العراقي.
      </p>
    </div>
  );
}
