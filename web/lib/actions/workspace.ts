"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { and, count, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { ActionError } from "@/lib/requests/core";
import { audit } from "@/lib/audit";
import { run } from "./result";
import { createUploadTarget, storageDriver, type UploadTarget } from "@/lib/storage";
import { checkStored, deleteObject, issueTicket, readTicket } from "@/lib/storage/direct";
import { matchSpec } from "@/lib/storage/file-kinds";
import { COMPANY_VIEW_ROLES, getRequestRow, logRequestStatus, notifyMarket, requestNumber } from "@/lib/market/requests";
import { getAgreement, versionOf } from "@/lib/market/agreements";
import { MAX_WS_FILES, WS_LOCKED_STATUSES, getWorkspace, recordWsEvent, workspaceRole, type WsSide } from "@/lib/market/workspace";
import { ACTIVE_DISPUTE, DISPUTABLE_STATUSES, DISPUTE_CATEGORIES, adminUserIds, bumpCompleted, disputeNumber, disputesForRequest, finalDeliveryBlockers, getDispute } from "@/lib/market/completion";

/**
 * إجراءات مساحة العمل. كل إجراء يتحقق على الخادم من:
 * الجلسة، كون المستخدم طرفاً (العميل أو مقدم الخدمة المختار)، صلاحية دوره في الشركة، توثيق الهاتف،
 * وأن الطلب ليس مغلقاً. كل انتقال حالة تحديث مشروط بالحالة السابقة (ينجح مرة واحدة عند التزامن).
 * لا يُنشئ أي إجراء هنا عملية دفع أو حالة «مدفوع» أو قيداً مالياً.
 */

const FILE_KINDS = ["drawing", "image", "sheet", "doc"] as const;
const UUID_RE = /^[0-9a-f-]{36}$/i;
const id = (x: unknown) => {
  const s = String(x ?? "");
  if (!UUID_RE.test(s)) throw new ActionError("العنصر غير موجود.");
  return s;
};
const text = (x: unknown, max: number) => String(x ?? "").trim().slice(0, max);

type Ctx = Awaited<ReturnType<typeof context>>;

async function context(workspaceId: string, opts: { act?: boolean; side?: WsSide; relaxed?: boolean } = {}) {
  const user = await requireUser();
  const ws = await getWorkspace(id(workspaceId));
  if (!ws) throw new ActionError("مساحة العمل غير موجودة.");
  const a = await getAgreement(ws.agreementId);
  if (!a) throw new ActionError("مساحة العمل غير موجودة.");
  const role = await workspaceRole(user, a);
  if (!role) throw new ActionError("ليست لديك صلاحية على مساحة العمل هذه.");
  if (opts.side && role.side !== opts.side) throw new ActionError(opts.side === "client" ? "هذا الإجراء للعميل فقط." : "هذا الإجراء لمقدم الخدمة فقط.");
  if (opts.act !== false && !role.canAct) throw new ActionError("دورك في الشركة يسمح بالاطلاع والمتابعة فقط.");
  if (!user.phoneVerified) throw new ActionError("وثّق رقم هاتفك أولاً من صفحة «حسابي».");
  const row = await getRequestRow(a.requestId);
  if (!row) throw new ActionError("الطلب غير موجود.");
  if (!opts.relaxed && ((WS_LOCKED_STATUSES as readonly string[]).includes(row.request.status) || a.status === "cancelled")) throw new ActionError("الطلب مغلق؛ مساحة العمل للاطلاع فقط.");
  return { user, ws, a, side: role.side, row };
}

const links = (requestId: string) => ({ client: `/my-requests/${requestId}/workspace`, provider: `/provider/requests/${requestId}/workspace` });

/** أعضاء مقدم الخدمة الذين يتابعون التنفيذ (المهندس، أو أعضاء الشركة النشطون بأدوار الاطلاع) */
async function providerFollowers(type: string, pid: string) {
  if (type === "engineer") return [pid];
  const db = await getDb();
  const rows = await db
    .select({ userId: schema.companyMembers.userId })
    .from(schema.companyMembers)
    .where(and(eq(schema.companyMembers.companyId, pid), eq(schema.companyMembers.active, true), inArray(schema.companyMembers.role, [...COMPANY_VIEW_ROLES])));
  return rows.map((r) => r.userId);
}

async function notifyOther(c: Ctx, n: { type: string; title: string; body?: string }) {
  const l = links(c.a.requestId);
  const title = `${n.title} — ${requestNumber(c.row.request.number)}`;
  if (c.side === "provider") await notifyMarket([c.a.clientId], { ...n, title, link: l.client });
  else await notifyMarket((await providerFollowers(c.a.providerType, c.a.providerId)).filter((u) => u !== c.user.id), { ...n, title, link: l.provider });
}

const event = (c: Ctx, action: string, extra: { stageId?: string | null; refId?: string | null; note?: string | null } = {}) =>
  recordWsEvent({ workspaceId: c.ws.id, requestId: c.a.requestId, action, side: c.side, actorId: c.user.id, ...extra });

async function loadStage(c: Ctx, stageId: unknown) {
  const db = await getDb();
  const [s] = await db
    .select()
    .from(schema.workspaceStages)
    .where(and(eq(schema.workspaceStages.id, id(stageId)), eq(schema.workspaceStages.workspaceId, c.ws.id)))
    .limit(1);
  if (!s || s.status === "superseded") throw new ActionError("المرحلة غير موجودة أو استُبدلت بتعديل الاتفاق. أعد تحميل الصفحة.");
  return s;
}

/** يتحقق أن الملفات المختارة تخص مساحة العمل ورفعها المستخدم نفسه وغير مرتبطة بعنصر آخر */
async function ownFreeFiles(c: Ctx, raw: unknown[]) {
  const ids = [...new Set(raw.map((x) => String(x ?? "")).filter((x) => UUID_RE.test(x)))].slice(0, 20);
  if (!ids.length) return [];
  const db = await getDb();
  const F = schema.workspaceFiles;
  const rows = await db
    .select({ id: F.id })
    .from(F)
    .where(and(inArray(F.id, ids), eq(F.workspaceId, c.ws.id), eq(F.uploadedBy, c.user.id), isNull(F.archivedAt), isNull(F.messageId), isNull(F.submissionId), isNull(F.requestItemId), isNull(F.disputeId)));
  if (rows.length !== ids.length) throw new ActionError("بعض الملفات المرفقة غير متاحة (مرفقة سابقاً أو ليست لك). أعد رفعها.");
  return ids;
}

/* ───────────── بدء العمل ───────────── */

export async function authorizeStart(input: { workspaceId: string; confirm: boolean }) {
  return run(async () => {
    if (input.confirm !== true) throw new ActionError("أكّد الإقرار أولاً.");
    const c = await context(input.workspaceId, { side: "client" });
    if (c.row.request.status !== "awaiting_payment") throw new ActionError("الطلب ليس بانتظار بدء التنفيذ.");
    const db = await getDb();
    const [u] = await db
      .update(schema.workspaces)
      .set({ startAuthorizedAt: new Date(), startAuthorizedBy: c.user.id, updatedAt: new Date() })
      .where(and(eq(schema.workspaces.id, c.ws.id), isNull(schema.workspaces.startAuthorizedAt)))
      .returning({ id: schema.workspaces.id });
    if (!u) throw new ActionError("سبق تسجيل إذنك بالبدء.");
    await event(c, "start_authorized", { note: "الدفع الإلكتروني غير مفعّل — لا تُحصَّل أي مبالغ عبر المنصة" });
    await notifyOther(c, { type: "workspace.start_authorized", title: "أذن العميل ببدء العمل", body: "يمكنك الآن إعلان بدء التنفيذ من مساحة العمل." });
    await audit(c.user.id, "workspace.start_authorized", "workspace", c.ws.id);
    refresh();
    return {};
  });
}

export async function startExecution(input: { workspaceId: string }) {
  return run(async () => {
    const c = await context(input.workspaceId, { side: "provider" });
    if (!c.ws.startAuthorizedAt) throw new ActionError("بانتظار إذن العميل ببدء العمل.");
    if (c.ws.startedAt || c.row.request.status === "in_progress") throw new ActionError("سبق إعلان بدء التنفيذ.");
    if (c.row.request.status !== "awaiting_payment") throw new ActionError("الطلب ليس بانتظار بدء التنفيذ.");
    const db = await getDb();
    const [u] = await db
      .update(schema.workspaces)
      .set({ startedAt: new Date(), startedBy: c.user.id, startedOnVersion: c.a.approvedVersion, updatedAt: new Date() })
      .where(and(eq(schema.workspaces.id, c.ws.id), isNull(schema.workspaces.startedAt), sql`${schema.workspaces.startAuthorizedAt} is not null`))
      .returning({ id: schema.workspaces.id });
    if (!u) throw new ActionError("سبق إعلان بدء التنفيذ.");
    const [r] = await db
      .update(schema.marketRequests)
      .set({ status: "in_progress", updatedAt: new Date() })
      .where(and(eq(schema.marketRequests.id, c.a.requestId), eq(schema.marketRequests.status, "awaiting_payment")))
      .returning({ id: schema.marketRequests.id });
    if (r) await logRequestStatus(c.a.requestId, "awaiting_payment", "in_progress", c.user.id, "بدء التنفيذ بإذن العميل — الدفع الإلكتروني غير مفعّل ولم تُسجَّل أي دفعة");
    await event(c, "execution_started", { note: `على نسخة الاتفاق ${c.a.approvedVersion}` });
    await notifyOther(c, { type: "workspace.started", title: "بدأ مقدم الخدمة التنفيذ" });
    await audit(c.user.id, "workspace.execution_started", "workspace", c.ws.id, { version: c.a.approvedVersion });
    refresh();
    return {};
  });
}

/* ───────────── المراحل ───────────── */

export async function startStage(input: { stageId: string; workspaceId: string }) {
  return run(async () => {
    const c = await context(input.workspaceId, { side: "provider" });
    if (!c.ws.startedAt) throw new ActionError("أعلن بدء التنفيذ أولاً.");
    const s = await loadStage(c, input.stageId);
    const db = await getDb();
    const S = schema.workspaceStages;
    const [u] = await db
      .update(S)
      .set({ status: "in_progress", startedAt: new Date(), startedBy: c.user.id, updatedAt: new Date() })
      .where(and(eq(S.id, s.id), eq(S.status, "pending")))
      .returning({ id: S.id });
    if (!u) throw new ActionError("تغيّرت حالة المرحلة. أعد تحميل الصفحة.");
    await event(c, "stage_started", { stageId: s.id, note: s.title });
    await notifyOther(c, { type: "workspace.stage_started", title: `بدأت مرحلة «${s.title}»` });
    await audit(c.user.id, "workspace.stage_started", "workspace_stage", s.id);
    refresh();
    return {};
  });
}

export async function submitStage(input: { workspaceId: string; stageId: string; note: string; fileIds: string[] }) {
  return run(async () => {
    const c = await context(input.workspaceId, { side: "provider" });
    const s = await loadStage(c, input.stageId);
    const note = text(input.note, 3000);
    if (note.length < 5) throw new ActionError("اكتب ملخص ما سلّمته في هذه المرحلة (5 أحرف على الأقل).");
    const fileIds = await ownFreeFiles(c, Array.isArray(input.fileIds) ? input.fileIds : []);
    const db = await getDb();
    const S = schema.workspaceStages;
    const [u] = await db
      .update(S)
      .set({ status: "submitted", submittedAt: new Date(), submittedBy: c.user.id, updatedAt: new Date() })
      .where(and(eq(S.id, s.id), eq(S.status, "in_progress")))
      .returning({ id: S.id });
    if (!u) throw new ActionError(s.status === "submitted" ? "المرحلة مسلّمة وبانتظار مراجعة العميل." : "المرحلة ليست قيد التنفيذ.");
    const [sub] = await db.insert(schema.workspaceSubmissions).values({ workspaceId: c.ws.id, stageId: s.id, kind: "stage", note, submittedBy: c.user.id }).returning();
    if (fileIds.length) await db.update(schema.workspaceFiles).set({ submissionId: sub.id, stageId: s.id }).where(inArray(schema.workspaceFiles.id, fileIds));
    await event(c, "stage_submitted", { stageId: s.id, refId: sub.id, note: `${s.title}${fileIds.length ? ` — ${fileIds.length} ملف` : ""}` });
    await notifyOther(c, { type: "workspace.stage_submitted", title: `سلّم مقدم الخدمة مرحلة «${s.title}» وتنتظر مراجعتك`, body: note.slice(0, 200) });
    await audit(c.user.id, "workspace.stage_submitted", "workspace_stage", s.id, { submission: sub.id, files: fileIds.length });
    refresh();
    return {};
  });
}

export async function decideSubmission(input: { workspaceId: string; submissionId: string; decision: "approve" | "reject"; note?: string }) {
  return run(async () => {
    const c = await context(input.workspaceId, { side: "client" });
    const decision = input.decision === "approve" ? "approve" : input.decision === "reject" ? "reject" : null;
    if (!decision) throw new ActionError("قرار غير صالح.");
    const note = text(input.note, 3000);
    if (decision === "reject" && note.length < 5) throw new ActionError("اكتب ما المطلوب تعديله ليعرفه مقدم الخدمة.");
    const db = await getDb();
    const B = schema.workspaceSubmissions;
    const [sub] = await db.select().from(B).where(and(eq(B.id, id(input.submissionId)), eq(B.workspaceId, c.ws.id))).limit(1);
    if (!sub?.stageId) throw new ActionError("التسليم غير موجود.");
    const s = await loadStage(c, sub.stageId);
    const [d] = await db
      .update(B)
      .set({ status: decision === "approve" ? "approved" : "rejected", decidedAt: new Date(), decidedBy: c.user.id, decisionNote: note || null })
      .where(and(eq(B.id, sub.id), eq(B.status, "pending")))
      .returning({ id: B.id });
    if (!d) throw new ActionError("سبق اتخاذ قرار في هذا التسليم.");
    const S = schema.workspaceStages;
    await db
      .update(S)
      .set(decision === "approve" ? { status: "approved", approvedAt: new Date(), approvedBy: c.user.id, updatedAt: new Date() } : { status: "in_progress", updatedAt: new Date() })
      .where(and(eq(S.id, s.id), eq(S.status, "submitted")));
    await event(c, decision === "approve" ? "stage_approved" : "stage_rejected", { stageId: s.id, refId: sub.id, note: decision === "approve" ? s.title : `${s.title}: ${note}` });
    await notifyOther(c, {
      type: decision === "approve" ? "workspace.stage_approved" : "workspace.stage_rejected",
      title: decision === "approve" ? `اعتمد العميل مرحلة «${s.title}»` : `طلب العميل تعديل تسليم مرحلة «${s.title}»`,
      body: note ? note.slice(0, 200) : undefined,
    });
    await audit(c.user.id, `workspace.submission_${decision === "approve" ? "approved" : "rejected"}`, "workspace_submission", sub.id);
    refresh();
    return {};
  });
}

/* ───────────── طلبات التوضيح والتعديل ───────────── */

export async function openWorkItem(input: { workspaceId: string; kind: "clarification" | "change"; body: string; stageId?: string; fileIds?: string[] }) {
  return run(async () => {
    const c = await context(input.workspaceId, { side: "client" });
    const kind = input.kind === "change" ? "change" : input.kind === "clarification" ? "clarification" : null;
    if (!kind) throw new ActionError("نوع الطلب غير صالح.");
    const body = text(input.body, 3000);
    if (body.length < 10) throw new ActionError("اشرح طلبك بوضوح (10 أحرف على الأقل).");
    const stage = input.stageId ? await loadStage(c, input.stageId) : null;
    const fileIds = await ownFreeFiles(c, Array.isArray(input.fileIds) ? input.fileIds : []);
    const db = await getDb();
    if (kind === "change") {
      if (!c.ws.startedAt) throw new ActionError("طلبات التعديل تبدأ بعد بدء التنفيذ. للاستفسار استخدم طلب توضيح.");
      const v = c.a.approvedVersion ? await versionOf(c.a.id, c.a.approvedVersion) : null;
      const limit = v?.terms.revisionsIncluded ?? 0;
      // حجز تعديل من الرصيد بتحديث مشروط (لا يتجاوز الحد حتى مع التزامن)
      const [ok] = await db
        .update(schema.workspaces)
        .set({ changeRequestsUsed: sql`${schema.workspaces.changeRequestsUsed} + 1`, updatedAt: new Date() })
        .where(and(eq(schema.workspaces.id, c.ws.id), lt(schema.workspaces.changeRequestsUsed, limit)))
        .returning({ used: schema.workspaces.changeRequestsUsed });
      if (!ok) throw new ActionError(`استُنفدت التعديلات المشمولة في الاتفاق (${limit}). أي تعديل إضافي يحتاج نسخة جديدة من الاتفاق يوافق عليها الطرفان.`);
    }
    const [item] = await db.insert(schema.workspaceRequests).values({ workspaceId: c.ws.id, stageId: stage?.id ?? null, kind, body, createdBy: c.user.id }).returning();
    if (fileIds.length) await db.update(schema.workspaceFiles).set({ requestItemId: item.id, stageId: stage?.id ?? null }).where(inArray(schema.workspaceFiles.id, fileIds));
    await event(c, "item_opened", { stageId: stage?.id, refId: item.id, note: `${kind === "change" ? "طلب تعديل" : "طلب توضيح"}: ${body.slice(0, 200)}` });
    await notifyOther(c, { type: `workspace.${kind}`, title: kind === "change" ? "طلب تعديل جديد من العميل" : "طلب توضيح جديد من العميل", body: body.slice(0, 200) });
    await audit(c.user.id, "workspace.item_opened", "workspace_request", item.id, { kind });
    refresh();
    return {};
  });
}

export async function answerWorkItem(input: { workspaceId: string; itemId: string; response: string; fileIds?: string[] }) {
  return run(async () => {
    const c = await context(input.workspaceId, { side: "provider" });
    const response = text(input.response, 3000);
    if (response.length < 5) throw new ActionError("اكتب ردك (5 أحرف على الأقل).");
    const fileIds = await ownFreeFiles(c, Array.isArray(input.fileIds) ? input.fileIds : []);
    const db = await getDb();
    const R = schema.workspaceRequests;
    const [u] = await db
      .update(R)
      .set({ status: "answered", response, respondedAt: new Date(), respondedBy: c.user.id, updatedAt: new Date() })
      .where(and(eq(R.id, id(input.itemId)), eq(R.workspaceId, c.ws.id), eq(R.status, "open")))
      .returning();
    if (!u) throw new ActionError("الطلب ليس بانتظار رد. أعد تحميل الصفحة.");
    if (fileIds.length) await db.update(schema.workspaceFiles).set({ requestItemId: u.id, stageId: u.stageId }).where(inArray(schema.workspaceFiles.id, fileIds));
    await event(c, "item_answered", { stageId: u.stageId, refId: u.id, note: response.slice(0, 300) });
    await notifyOther(c, { type: "workspace.item_answered", title: `رد مقدم الخدمة على ${u.kind === "change" ? "طلب التعديل" : "طلب التوضيح"}`, body: response.slice(0, 200) });
    await audit(c.user.id, "workspace.item_answered", "workspace_request", u.id);
    refresh();
    return {};
  });
}

export async function closeWorkItem(input: { workspaceId: string; itemId: string; decision: "accept" | "reopen"; note?: string }) {
  return run(async () => {
    const c = await context(input.workspaceId, { side: "client" });
    const accept = input.decision === "accept";
    if (!accept && input.decision !== "reopen") throw new ActionError("قرار غير صالح.");
    const note = text(input.note, 2000);
    if (!accept && note.length < 5) throw new ActionError("اكتب سبب عدم قبول الرد.");
    const db = await getDb();
    const R = schema.workspaceRequests;
    const [u] = await db
      .update(R)
      .set(accept ? { status: "accepted", closedAt: new Date(), closedBy: c.user.id, updatedAt: new Date() } : { status: "open", rejections: sql`${R.rejections} + 1`, updatedAt: new Date() })
      .where(and(eq(R.id, id(input.itemId)), eq(R.workspaceId, c.ws.id), eq(R.status, "answered")))
      .returning();
    if (!u) throw new ActionError("الطلب ليس بانتظار قرارك. أعد تحميل الصفحة.");
    await event(c, accept ? "item_accepted" : "item_reopened", { stageId: u.stageId, refId: u.id, note: note || null });
    await notifyOther(c, { type: accept ? "workspace.item_accepted" : "workspace.item_reopened", title: accept ? "قبل العميل ردك" : "لم يقبل العميل ردك وأعاد فتح الطلب", body: note ? note.slice(0, 200) : undefined });
    await audit(c.user.id, accept ? "workspace.item_accepted" : "workspace.item_reopened", "workspace_request", u.id);
    refresh();
    return {};
  });
}

/* ───────────── المحادثة ───────────── */

export type WsMessageState = { error?: string; sent?: number };

export async function sendWorkspaceMessage(_prev: WsMessageState, fd: FormData): Promise<WsMessageState> {
  const res = await run(async () => {
    const c = await context(String(fd.get("workspaceId") ?? ""));
    const body = text(fd.get("body"), 2100);
    const fileIds = await ownFreeFiles(c, fd.getAll("fileId"));
    if (body.length < 1 && !fileIds.length) throw new ActionError("اكتب رسالتك أو أرفق ملفاً.");
    if (body.length > 2000) throw new ActionError("الحد الأقصى 2000 حرف.");
    const stageRaw = String(fd.get("stageId") ?? "");
    const stage = stageRaw ? await loadStage(c, stageRaw) : null;
    const db = await getDb();
    const [m] = await db
      .insert(schema.proposalMessages)
      .values({ proposalId: c.a.proposalId, requestId: c.a.requestId, senderId: c.user.id, side: c.side, body: body || "(ملفات مرفقة)", stageId: stage?.id ?? null })
      .returning({ id: schema.proposalMessages.id });
    if (fileIds.length) await db.update(schema.workspaceFiles).set({ messageId: m.id, stageId: stage?.id ?? null }).where(inArray(schema.workspaceFiles.id, fileIds));
    await event(c, "message", { stageId: stage?.id, refId: m.id, note: (body || `${fileIds.length} ملف`).slice(0, 160) });
    await notifyOther(c, { type: "workspace.message", title: c.side === "client" ? "رسالة جديدة من العميل" : "رسالة جديدة من مقدم الخدمة", body: body.slice(0, 200) || undefined });
    refresh();
    return { sent: Date.now() };
  });
  return res.ok ? { sent: res.sent } : { error: res.error };
}

/* ───────────── الملفات (رفع مباشر موقّع + فحص المحتوى) ───────────── */

type Started = { target: UploadTarget; ticket: string };

/** سياق رفع أدلة النزاع: مسموح إن وُجد نزاع/شكوى فعّالة، أو كان الطلب في حالة يجوز فيها فتح نزاع أو شكوى */
async function evidenceContext(workspaceId: string) {
  const c = await context(workspaceId, { relaxed: true });
  const st = c.row.request.status;
  const active = (await disputesForRequest(c.a.requestId)).some((d) => (ACTIVE_DISPUTE as readonly string[]).includes(d.status));
  if (!active && !(DISPUTABLE_STATUSES as readonly string[]).includes(st) && st !== "completed") throw new ActionError("لا يمكن إرفاق أدلة في حالة الطلب الحالية.");
  return c;
}

export async function startWorkspaceUpload(input: { workspaceId: string; name: string; size: number; stageId?: string; standalone?: boolean; purpose?: "dispute" }) {
  return run<Started>(async () => {
    if (storageDriver() === "none") throw new ActionError("خدمة تخزين الملفات غير مفعّلة حالياً.");
    const evidence = input.purpose === "dispute";
    const c = evidence ? await evidenceContext(input.workspaceId) : await context(input.workspaceId);
    const stage = input.stageId ? await loadStage(c, input.stageId) : null;
    const name = String(input.name ?? "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 180) || "file";
    const match = matchSpec([...FILE_KINDS], name);
    if (!match) throw new ActionError("صيغة غير مدعومة. المقبول: PDF، DWG، DXF، صور JPG/PNG/WEBP، Excel/CSV، Word.");
    if (!Number.isFinite(input.size) || input.size <= 0) throw new ActionError("الملف فارغ.");
    if (input.size > match.maxBytes) throw new ActionError(`حجم الملف أكبر من المسموح (${Math.round(match.maxBytes / 1048576)} ميغابايت).`);
    const db = await getDb();
    const [{ n }] = await db.select({ n: count() }).from(schema.workspaceFiles).where(and(eq(schema.workspaceFiles.workspaceId, c.ws.id), isNull(schema.workspaceFiles.archivedAt)));
    if (n >= MAX_WS_FILES) throw new ActionError(`الحد الأقصى ${MAX_WS_FILES} ملف لمساحة العمل.`);
    const key = `workspaces/${c.ws.id}/${randomUUID()}.${match.spec.ext}`;
    const target = await createUploadTarget(key, match.spec.mime, match.maxBytes);
    const extra = JSON.stringify({ stageId: stage?.id ?? null, standalone: input.standalone === true && !evidence, evidence });
    return { target, ticket: issueTicket({ scope: "workspace_file", userId: c.user.id, owner: c.ws.id, key, name, mime: match.spec.mime, maxBytes: match.maxBytes, extra }) };
  });
}

export async function finishWorkspaceUpload(ticket: string) {
  return run<{ id: string; name: string }>(async () => {
    const me = await getCurrentUser();
    const t = me && readTicket(ticket, "workspace_file", me.id);
    if (!t) throw new ActionError("انتهت صلاحية عملية الرفع. أعد رفع الملف.");
    let purpose: { evidence?: boolean } = {};
    try {
      purpose = JSON.parse(t.extra ?? "{}");
    } catch {
      // تذكرة موقّعة
    }
    const c = await (purpose.evidence ? evidenceContext(t.owner) : context(t.owner)).catch(async (e) => {
      await deleteObject(t.key);
      throw e;
    });
    const match = matchSpec([...FILE_KINDS], t.name);
    const { reason, size } = await checkStored(t.key, t.maxBytes, match?.spec.magic);
    if (reason || !match) {
      await deleteObject(t.key);
      throw new ActionError(reason ?? "صيغة غير مدعومة.");
    }
    let extra: { stageId: string | null; standalone: boolean } = { stageId: null, standalone: false };
    try {
      extra = JSON.parse(t.extra ?? "{}");
    } catch {
      // تذكرة موقّعة؛ لا يحدث عملياً
    }
    const db = await getDb();
    const [f] = await db
      .insert(schema.workspaceFiles)
      .values({ workspaceId: c.ws.id, requestId: c.a.requestId, uploadedBy: c.user.id, side: c.side, fileName: t.name, storageKey: t.key, mime: t.mime, size, stageId: extra.stageId ?? null })
      .returning({ id: schema.workspaceFiles.id });
    await event(c, "file_uploaded", { stageId: extra.stageId, refId: f.id, note: t.name });
    if (extra.standalone) await notifyOther(c, { type: "workspace.file", title: `ملف جديد في مساحة العمل: ${t.name}` });
    await audit(c.user.id, "workspace.file_uploaded", "workspace_file", f.id, { size });
    if (extra.standalone) refresh();
    return { id: f.id, name: t.name };
  });
}

/** إخفاء ملف (لا حذف). الملف المرتبط برسالة أو تسليم أو طلب يبقى دليلاً ولا يُخفى */
export async function archiveWorkspaceFile(input: { workspaceId: string; fileId: string }) {
  return run(async () => {
    const c = await context(input.workspaceId);
    const db = await getDb();
    const F = schema.workspaceFiles;
    const [f] = await db.select().from(F).where(and(eq(F.id, id(input.fileId)), eq(F.workspaceId, c.ws.id))).limit(1);
    if (!f || f.archivedAt) throw new ActionError("الملف غير موجود.");
    if (f.uploadedBy !== c.user.id) throw new ActionError("لا يمكنك إخفاء ملف رفعه غيرك.");
    if (f.messageId || f.submissionId || f.requestItemId || f.disputeId) throw new ActionError("الملف مرتبط برسالة أو تسليم أو طلب أو نزاع، ويبقى محفوظاً كسجل.");
    if ((await disputesForRequest(c.a.requestId)).length) throw new ActionError("الملفات محفوظة كأدلة لوجود نزاع أو شكوى على الطلب، ولا يمكن إخفاؤها.");
    const [u] = await db.update(F).set({ archivedAt: new Date() }).where(and(eq(F.id, f.id), isNull(F.archivedAt), isNull(F.messageId), isNull(F.submissionId), isNull(F.requestItemId))).returning({ id: F.id });
    if (!u) throw new ActionError("تغيّرت حالة الملف. أعد تحميل الصفحة.");
    await event(c, "file_archived", { stageId: f.stageId, refId: f.id, note: f.fileName });
    await audit(c.user.id, "workspace.file_archived", "workspace_file", f.id);
    refresh();
    return {};
  });
}


/* ═════════════ الجزء الثالث: التسليم النهائي والإكمال ═════════════ */

const DELIVERY_FROM = ["in_progress", "revision_requested"] as const;

/** التسليم النهائي: إجراء رسمي من مقدم الخدمة (ملخص + ملفات + إقرار)، بعد اعتماد كل المراحل */
export async function submitFinalDelivery(input: { workspaceId: string; note: string; fileIds: string[]; confirm: boolean }) {
  return run(async () => {
    const c = await context(input.workspaceId, { side: "provider" });
    if (input.confirm !== true) throw new ActionError("أكّد أن التسليم يشمل جميع المخرجات المتفق عليها.");
    if (!c.ws.startedAt) throw new ActionError("لم يبدأ التنفيذ بعد.");
    if (!(DELIVERY_FROM as readonly string[]).includes(c.row.request.status)) throw new ActionError(c.row.request.status === "awaiting_client_review" ? "يوجد تسليم نهائي بانتظار مراجعة العميل." : "لا يمكن التسليم النهائي في حالة الطلب الحالية.");
    const note = text(input.note, 4000);
    if (note.length < 10) throw new ActionError("اكتب ملخص التسليم النهائي وما يشمله (10 أحرف على الأقل).");
    const fileIds = await ownFreeFiles(c, Array.isArray(input.fileIds) ? input.fileIds : []);
    if (!fileIds.length) throw new ActionError("أرفق ملفات التسليم النهائي (ملف واحد على الأقل).");
    const blockers = await finalDeliveryBlockers(c.ws.id);
    if (blockers.length) throw new ActionError(`لا يمكن التسليم النهائي بعد: ${blockers.join(" · ")}`);
    const db = await getDb();
    const from = c.row.request.status;
    const sub = await db.transaction(async (tx) => {
      const [r] = await tx
        .update(schema.marketRequests)
        .set({ status: "awaiting_client_review", updatedAt: new Date() })
        .where(and(eq(schema.marketRequests.id, c.a.requestId), eq(schema.marketRequests.status, from)))
        .returning({ id: schema.marketRequests.id });
      if (!r) throw new ActionError("تغيّرت حالة الطلب. أعد تحميل الصفحة.");
      const [b] = await tx.insert(schema.workspaceSubmissions).values({ workspaceId: c.ws.id, kind: "final", note, submittedBy: c.user.id }).returning();
      await tx.update(schema.workspaceFiles).set({ submissionId: b.id }).where(inArray(schema.workspaceFiles.id, fileIds));
      return b;
    });
    await logRequestStatus(c.a.requestId, from, "awaiting_client_review", c.user.id, "تسليم نهائي من مقدم الخدمة");
    await event(c, "final_submitted", { refId: sub.id, note: `${fileIds.length} ملف — ${note.slice(0, 200)}` });
    await notifyOther(c, { type: "workspace.final_submitted", title: "سلّم مقدم الخدمة العمل نهائياً وينتظر مراجعتك", body: note.slice(0, 200) });
    await audit(c.user.id, "workspace.final_submitted", "workspace_submission", sub.id, { files: fileIds.length });
    refresh();
    return {};
  });
}

/** قرار العميل على التسليم النهائي: القبول (يكمل الطلب) أو طلب تعديل ضمن التعديلات المشمولة */
export async function decideFinalDelivery(input: { workspaceId: string; submissionId: string; decision: "accept" | "revise"; note?: string; confirm?: boolean }) {
  return run<{ completed?: boolean }>(async () => {
    const c = await context(input.workspaceId, { side: "client" });
    const accept = input.decision === "accept";
    if (!accept && input.decision !== "revise") throw new ActionError("قرار غير صالح.");
    const note = text(input.note, 3000);
    const db = await getDb();
    const B = schema.workspaceSubmissions;
    const [sub] = await db.select().from(B).where(and(eq(B.id, id(input.submissionId)), eq(B.workspaceId, c.ws.id), eq(B.kind, "final"))).limit(1);
    if (!sub) throw new ActionError("التسليم غير موجود.");
    if (sub.status !== "pending" || c.row.request.status !== "awaiting_client_review") throw new ActionError("سبق اتخاذ قرار في هذا التسليم.");

    if (accept) {
      if (input.confirm !== true) throw new ActionError("أكّد أنك راجعت التسليم وتقبله نهائياً.");
      // شرط الإكمال يُعاد التحقق منه في الخادم لحظة القبول
      const stages = await db.select({ status: schema.workspaceStages.status }).from(schema.workspaceStages).where(eq(schema.workspaceStages.workspaceId, c.ws.id));
      if (stages.some((s) => s.status !== "approved" && s.status !== "superseded")) throw new ActionError("توجد مراحل غير معتمدة؛ لا يمكن إكمال الطلب.");
      await db.transaction(async (tx) => {
        const [r] = await tx
          .update(schema.marketRequests)
          .set({ status: "completed", updatedAt: new Date() })
          .where(and(eq(schema.marketRequests.id, c.a.requestId), eq(schema.marketRequests.status, "awaiting_client_review")))
          .returning({ id: schema.marketRequests.id });
        if (!r) throw new ActionError("سبق اتخاذ قرار في هذا التسليم، أو تغيّرت حالة الطلب.");
        const [d] = await tx.update(B).set({ status: "approved", decidedAt: new Date(), decidedBy: c.user.id, decisionNote: note || null }).where(and(eq(B.id, sub.id), eq(B.status, "pending"))).returning({ id: B.id });
        if (!d) throw new ActionError("سبق اتخاذ قرار في هذا التسليم.");
        await tx.update(schema.workspaces).set({ completedAt: new Date(), completedBy: c.user.id, updatedAt: new Date() }).where(eq(schema.workspaces.id, c.ws.id));
        // طلبات التوضيح المتبقية تُغلق مع الإكمال (تبقى في السجل)
        await tx.update(schema.workspaceRequests).set({ status: "accepted", closedAt: new Date(), closedBy: c.user.id, updatedAt: new Date() }).where(and(eq(schema.workspaceRequests.workspaceId, c.ws.id), eq(schema.workspaceRequests.status, "answered")));
        await tx.update(schema.workspaceRequests).set({ status: "withdrawn", closedAt: new Date(), closedBy: c.user.id, updatedAt: new Date() }).where(and(eq(schema.workspaceRequests.workspaceId, c.ws.id), eq(schema.workspaceRequests.status, "open")));
        await bumpCompleted(c.a.providerType, c.a.providerId, tx);
      });
      await logRequestStatus(c.a.requestId, "awaiting_client_review", "completed", c.user.id, "قبل العميل التسليم النهائي");
      await event(c, "final_accepted", { refId: sub.id, note: note || null });
      await event(c, "completed", { note: "اكتمل الطلب بقبول العميل للتسليم النهائي" });
      await notifyOther(c, { type: "workspace.completed", title: "قبل العميل التسليم النهائي واكتمل الطلب", body: "يمكنك الآن تقييم العميل." });
      await audit(c.user.id, "workspace.completed", "workspace", c.ws.id, { submission: sub.id });
      refresh();
      return { completed: true };
    }

    if (note.length < 10) throw new ActionError("اشرح التعديلات المطلوبة بوضوح (10 أحرف على الأقل).");
    const v = c.a.approvedVersion ? await versionOf(c.a.id, c.a.approvedVersion) : null;
    const limit = v?.terms.revisionsIncluded ?? 0;
    await db.transaction(async (tx) => {
      const [d] = await tx.update(B).set({ status: "rejected", decidedAt: new Date(), decidedBy: c.user.id, decisionNote: note }).where(and(eq(B.id, sub.id), eq(B.status, "pending"))).returning({ id: B.id });
      if (!d) throw new ActionError("سبق اتخاذ قرار في هذا التسليم.");
      const [ok] = await tx
        .update(schema.workspaces)
        .set({ changeRequestsUsed: sql`${schema.workspaces.changeRequestsUsed} + 1`, updatedAt: new Date() })
        .where(and(eq(schema.workspaces.id, c.ws.id), lt(schema.workspaces.changeRequestsUsed, limit)))
        .returning({ id: schema.workspaces.id });
      if (!ok) throw new ActionError(`استُنفدت التعديلات المشمولة في الاتفاق (${limit}). يمكنك قبول التسليم، أو الاتفاق على تعديلات إضافية بنسخة جديدة من الاتفاق يوافق عليها الطرفان، أو فتح نزاع.`);
      const [r] = await tx
        .update(schema.marketRequests)
        .set({ status: "revision_requested", updatedAt: new Date() })
        .where(and(eq(schema.marketRequests.id, c.a.requestId), eq(schema.marketRequests.status, "awaiting_client_review")))
        .returning({ id: schema.marketRequests.id });
      if (!r) throw new ActionError("تغيّرت حالة الطلب. أعد تحميل الصفحة.");
    });
    await logRequestStatus(c.a.requestId, "awaiting_client_review", "revision_requested", c.user.id, "طلب العميل تعديلات على التسليم النهائي");
    await event(c, "final_revision", { refId: sub.id, note });
    await notifyOther(c, { type: "workspace.final_revision", title: "طلب العميل تعديلات على التسليم النهائي", body: note.slice(0, 200) });
    await audit(c.user.id, "workspace.final_revision", "workspace_submission", sub.id);
    refresh();
    return {};
  });
}

/* ───────────── التقييم المتبادل ───────────── */

export async function rateCounterparty(input: { workspaceId: string; rating: number; comment?: string }) {
  return run(async () => {
    const c = await context(input.workspaceId, { relaxed: true });
    if (c.row.request.status !== "completed") throw new ActionError("التقييم متاح بعد إكمال الطلب فقط.");
    const rating = Number(input.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new ActionError("اختر تقييماً من 1 إلى 5.");
    const comment = text(input.comment, 1000);
    const ratee = c.side === "client" ? { rateeType: c.a.providerType, rateeId: c.a.providerId } : { rateeType: "client", rateeId: c.a.clientId };
    if (ratee.rateeId === c.user.id) throw new ActionError("لا يمكنك تقييم نفسك.");
    const db = await getDb();
    const [r] = await db
      .insert(schema.marketReviews)
      .values({ requestId: c.a.requestId, raterSide: c.side, raterId: c.user.id, ...ratee, rating, comment })
      .onConflictDoNothing()
      .returning({ id: schema.marketReviews.id });
    if (!r) throw new ActionError("سبق تقييم هذا الطلب من جهتك؛ التقييم لا يتكرر ولا يُعدَّل.");
    await event(c, "review_submitted", { refId: r.id, note: `${rating}/5` });
    await notifyOther(c, { type: "workspace.review", title: c.side === "client" ? "قيّمك العميل على الطلب" : "قيّمك مقدم الخدمة على الطلب" });
    await audit(c.user.id, "market.review_submitted", "market_review", r.id, { rating });
    refresh();
    return {};
  });
}

/* ───────────── النزاعات والشكاوى (الطرفان) ───────────── */

async function notifyAdmins(title: string, disputeId: string) {
  await notifyMarket(await adminUserIds(), { type: "dispute.admin", title, link: `/admin/disputes/${disputeId}` });
}

export async function openDispute(input: { workspaceId: string; kind: "dispute" | "complaint"; category: string; description: string; desiredOutcome?: string; fileIds?: string[] }) {
  return run<{ id: string }>(async () => {
    const c = await context(input.workspaceId, { relaxed: true });
    const kind = input.kind === "dispute" ? "dispute" : input.kind === "complaint" ? "complaint" : null;
    if (!kind) throw new ActionError("النوع غير صالح.");
    if (!(input.category in DISPUTE_CATEGORIES)) throw new ActionError("اختر سبب النزاع.");
    const description = text(input.description, 6000);
    if (description.length < 30) throw new ActionError("اشرح المشكلة بالتفصيل (30 حرفاً على الأقل) مع ما حدث ومتى.");
    const desiredOutcome = text(input.desiredOutcome, 2000);
    const st = c.row.request.status;
    const existing = await disputesForRequest(c.a.requestId);
    if (kind === "dispute") {
      if (!(DISPUTABLE_STATUSES as readonly string[]).includes(st)) throw new ActionError("يُفتح النزاع أثناء التنفيذ أو مراجعة التسليم فقط. بعد الإكمال يمكنك تقديم شكوى.");
    } else {
      if (st === "cancelled") throw new ActionError("الطلب ملغى.");
      if (existing.some((d) => d.kind === "complaint" && d.openedSide === c.side && (ACTIVE_DISPUTE as readonly string[]).includes(d.status))) throw new ActionError("لديك شكوى مفتوحة على هذا الطلب بالفعل؛ أضف إفادتك إليها.");
    }
    const fileIds = await ownFreeFiles(c, Array.isArray(input.fileIds) ? input.fileIds : []);
    const db = await getDb();
    const d = await db.transaction(async (tx) => {
      if (kind === "dispute") {
        const [r] = await tx
          .update(schema.marketRequests)
          .set({ status: "disputed", updatedAt: new Date() })
          .where(and(eq(schema.marketRequests.id, c.a.requestId), eq(schema.marketRequests.status, st)))
          .returning({ id: schema.marketRequests.id });
        if (!r) throw new ActionError("تغيّرت حالة الطلب. أعد تحميل الصفحة.");
      }
      const [row] = await tx
        .insert(schema.disputes)
        .values({ requestId: c.a.requestId, workspaceId: c.ws.id, kind, category: input.category, openedBy: c.user.id, openedSide: c.side, description, desiredOutcome, previousRequestStatus: kind === "dispute" ? st : null })
        .returning();
      if (fileIds.length) await tx.update(schema.workspaceFiles).set({ disputeId: row.id }).where(inArray(schema.workspaceFiles.id, fileIds));
      return row;
    });
    const label = `${kind === "dispute" ? "نزاع" : "شكوى"} ${disputeNumber(d.number)}`;
    if (kind === "dispute") await logRequestStatus(c.a.requestId, st, "disputed", c.user.id, `فُتح ${label}`);
    await event(c, kind === "dispute" ? "dispute_opened" : "complaint_opened", { refId: d.id, note: `${label} — ${DISPUTE_CATEGORIES[input.category]}${fileIds.length ? ` — ${fileIds.length} ملف` : ""}` });
    await notifyOther(c, { type: `workspace.${kind}`, title: kind === "dispute" ? `فُتح ${label} وجُمّد الطلب حتى قرار الإدارة` : `قُدّمت ${label} على الطلب` });
    await notifyAdmins(`${label} جديد${kind === "complaint" ? "ة" : ""} على الطلب ${requestNumber(c.row.request.number)}`, d.id);
    await audit(c.user.id, `market.${kind}_opened`, "dispute", d.id, { category: input.category, files: fileIds.length });
    refresh();
    return { id: d.id };
  });
}

async function partyDispute(disputeId: unknown) {
  const d = await getDispute(id(disputeId));
  if (!d) throw new ActionError("النزاع غير موجود.");
  const c = await context(d.workspaceId, { relaxed: true });
  return { c, d };
}

export async function addDisputeStatement(input: { disputeId: string; body: string; fileIds?: string[] }) {
  return run(async () => {
    const { c, d } = await partyDispute(input.disputeId);
    if (!(ACTIVE_DISPUTE as readonly string[]).includes(d.status)) throw new ActionError("النزاع مغلق.");
    const body = text(input.body, 4000);
    if (body.length < 5) throw new ActionError("اكتب إفادتك.");
    const fileIds = await ownFreeFiles(c, Array.isArray(input.fileIds) ? input.fileIds : []);
    const db = await getDb();
    const [m] = await db.insert(schema.disputeMessages).values({ disputeId: d.id, authorId: c.user.id, side: c.side, body }).returning({ id: schema.disputeMessages.id });
    if (fileIds.length) await db.update(schema.workspaceFiles).set({ disputeId: d.id }).where(inArray(schema.workspaceFiles.id, fileIds));
    await event(c, "dispute_statement", { refId: m.id, note: `${disputeNumber(d.number)}${fileIds.length ? ` — ${fileIds.length} ملف` : ""}` });
    await notifyOther(c, { type: "dispute.statement", title: `إفادة جديدة في ${disputeNumber(d.number)}` });
    await audit(c.user.id, "dispute.statement", "dispute", d.id);
    refresh();
    return {};
  });
}

/** سحب النزاع (لصاحبه فقط): يعود الطلب إلى حالته قبل النزاع */
export async function withdrawDispute(input: { disputeId: string }) {
  return run(async () => {
    const { c, d } = await partyDispute(input.disputeId);
    if (d.openedSide !== c.side) throw new ActionError("يسحب النزاعَ من فتحه فقط.");
    const db = await getDb();
    await db.transaction(async (tx) => {
      const [w] = await tx
        .update(schema.disputes)
        .set({ status: "withdrawn", resolvedAt: new Date(), resolvedBy: c.user.id, updatedAt: new Date() })
        .where(and(eq(schema.disputes.id, d.id), inArray(schema.disputes.status, [...ACTIVE_DISPUTE])))
        .returning({ id: schema.disputes.id });
      if (!w) throw new ActionError("النزاع مغلق بالفعل.");
      if (d.kind === "dispute" && d.previousRequestStatus) {
        const [r] = await tx
          .update(schema.marketRequests)
          .set({ status: d.previousRequestStatus as "in_progress", updatedAt: new Date() })
          .where(and(eq(schema.marketRequests.id, c.a.requestId), eq(schema.marketRequests.status, "disputed")))
          .returning({ id: schema.marketRequests.id });
        if (!r) throw new ActionError("تغيّرت حالة الطلب. أعد تحميل الصفحة.");
      }
    });
    if (d.kind === "dispute" && d.previousRequestStatus) await logRequestStatus(c.a.requestId, "disputed", d.previousRequestStatus, c.user.id, `سُحب ${disputeNumber(d.number)}`);
    await event(c, "dispute_withdrawn", { refId: d.id, note: disputeNumber(d.number) });
    await notifyOther(c, { type: "dispute.withdrawn", title: `سُحب ${disputeNumber(d.number)}` });
    await audit(c.user.id, "dispute.withdrawn", "dispute", d.id);
    refresh();
    return {};
  });
}
