import "server-only";
import { headers } from "next/headers";
import { and, asc, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { AgreementMilestone, AgreementTerms } from "@/lib/db/agreement-schema";
import type { CurrentUser } from "@/lib/auth/session";
import { clientIp } from "@/lib/auth/session";
import { COMPANY_VIEW_ROLES, providerIdentity } from "@/lib/market/requests";
import { versionOf, type Agreement } from "@/lib/market/agreements";

/**
 * مساحة العمل: منطق مشترك بين الصفحات والإجراءات.
 * الوصول للعميل صاحب الطلب ولمقدم الخدمة المختار فقط — لا وصول اعتيادي للإدارة.
 * أدوار الشركة: المالك والمدير ومدير المشروع ينفّذون، ومسؤول الطلبات يطّلع فقط.
 */

export type Workspace = typeof schema.workspaces.$inferSelect;
export type Stage = typeof schema.workspaceStages.$inferSelect;
export type Submission = typeof schema.workspaceSubmissions.$inferSelect;
export type WorkItem = typeof schema.workspaceRequests.$inferSelect;
export type WsFile = typeof schema.workspaceFiles.$inferSelect;
export type WsSide = "client" | "provider";

/** أدوار الشركة التي تدير التنفيذ */
export const COMPANY_EXECUTION_ROLES = ["owner", "manager", "project_manager"] as const;
/** أدوار الشركة التي توافق على الاتفاق ونسخه */
export const COMPANY_AGREEMENT_ROLES = ["owner", "manager"] as const;

export const WS_LOCKED_STATUSES = ["completed", "cancelled", "disputed"] as const;
export const SINGLE_STAGE_TITLE = "تنفيذ نطاق الاتفاق كاملاً";
export const MAX_WS_FILES = 200;

export const STAGE_STATUS_LABELS: Record<Stage["status"], string> = {
  pending: "لم تبدأ",
  in_progress: "قيد التنفيذ",
  submitted: "مسلّمة — بانتظار مراجعة العميل",
  approved: "معتمدة من العميل",
  superseded: "مستبدلة بتعديل الاتفاق",
};

export const ITEM_STATUS_LABELS: Record<WorkItem["status"], string> = {
  open: "بانتظار رد مقدم الخدمة",
  answered: "تم الرد — بانتظار العميل",
  accepted: "مقبول ومغلق",
  withdrawn: "سحبه العميل",
};

export const ITEM_KIND_LABELS: Record<string, string> = { clarification: "طلب توضيح", change: "طلب تعديل" };

export const WS_EVENT_LABELS: Record<string, string> = {
  created: "فُتحت مساحة العمل",
  start_authorized: "أذن العميل ببدء العمل",
  execution_started: "أعلن مقدم الخدمة بدء التنفيذ",
  stage_started: "بدأت مرحلة",
  stage_submitted: "سُلّمت مرحلة للمراجعة",
  stage_approved: "اعتمد العميل المرحلة",
  stage_rejected: "طلب العميل تعديل التسليم",
  stages_synced: "حُدّثت المراحل غير المبدوءة وفق نسخة الاتفاق السارية",
  message: "رسالة",
  file_uploaded: "رُفع ملف",
  file_archived: "أُخفي ملف",
  item_opened: "فُتح طلب",
  item_answered: "رد مقدم الخدمة",
  item_accepted: "قبل العميل الرد",
  item_reopened: "رفض العميل الرد وأعاد فتح الطلب",
  item_withdrawn: "سحب العميل الطلب",
  final_submitted: "سلّم مقدم الخدمة العمل نهائياً",
  final_accepted: "قبل العميل التسليم النهائي",
  final_revision: "طلب العميل تعديلات على التسليم النهائي",
  completed: "اكتمل الطلب",
  review_submitted: "قُدّم تقييم",
  dispute_opened: "فُتح نزاع",
  complaint_opened: "قُدّمت شكوى",
  dispute_statement: "إفادة في نزاع",
  dispute_admin_statement: "إفادة من إدارة المنصة",
  dispute_withdrawn: "سُحب نزاع أو شكوى",
  dispute_resolved: "صدر قرار الإدارة",
};

export const SIDE_NAMES: Record<string, string> = { client: "العميل", provider: "مقدم الخدمة", system: "المنصة", admin: "إدارة المنصة" };

/** كل من يتابع التنفيذ من جهة مقدم الخدمة (المهندس، أو أعضاء الشركة النشطون بأدوار الاطلاع) — لإشعارات النزاعات */
export async function providerFollowerIds(type: string, pid: string) {
  if (type === "engineer") return [pid];
  const db = await getDb();
  const rows = await db
    .select({ userId: schema.companyMembers.userId })
    .from(schema.companyMembers)
    .where(and(eq(schema.companyMembers.companyId, pid), eq(schema.companyMembers.active, true), inArray(schema.companyMembers.role, [...COMPANY_VIEW_ROLES])));
  return rows.map((r) => r.userId);
}

/* ───────────── الصلاحيات ───────────── */

export type WsRole = { side: WsSide; canAct: boolean; companyRole?: string };

/**
 * دور المستخدم في مساحة العمل: العميل، أو مقدم الخدمة المختار. الإدارة وغيرها: null.
 * canAct لمقدم الخدمة: المهندس نفسه، أو المالك/المدير/مدير المشروع في الشركة. مسؤول الطلبات: اطلاع.
 */
export async function workspaceRole(user: CurrentUser, a: Pick<Agreement, "clientId" | "providerType" | "providerId">): Promise<WsRole | null> {
  if (a.clientId === user.id) return { side: "client", canAct: true };
  const p = await providerIdentity(user);
  if (!p || p.type !== a.providerType || p.id !== a.providerId) return null;
  if (p.status === "suspended" || p.status === "banned") return null;
  if (p.type === "engineer") return { side: "provider", canAct: true };
  return { side: "provider", canAct: (COMPANY_EXECUTION_ROLES as readonly string[]).includes(p.companyRole ?? ""), companyRole: p.companyRole };
}

/* ───────────── المراحل والمبالغ ───────────── */

/** مراحل الاتفاق الفعلية: مراحله المحددة، أو مرحلة واحدة 100% إن لم يحدد مراحل */
export function effectiveMilestones(t: AgreementTerms): AgreementMilestone[] {
  return t.milestones.length ? t.milestones : [{ title: SINGLE_STAGE_TITLE, percent: 100 }];
}

/** مبلغ كل مرحلة بالدينار: تقريب لأسفل، والباقي على المرحلة الأخيرة ليطابق المجموع السعر */
export function stageAmounts(price: number, ms: AgreementMilestone[]): number[] {
  const amounts = ms.map((m) => Math.floor((price * m.percent) / 100));
  const diff = price - amounts.reduce((a, b) => a + b, 0);
  if (amounts.length) amounts[amounts.length - 1] += diff;
  return amounts;
}

export const splitCommission = (gross: number, bp: number) => {
  const commission = Math.round((gross * bp) / 10000);
  return { commission, providerNet: gross - commission };
};

/** المراحل التي بدأت (لا تُستبدل ولا تتغير) */
export const isStarted = (s: Pick<Stage, "status">) => s.status === "in_progress" || s.status === "submitted" || s.status === "approved";

/**
 * هل يجوز اعتماد شروط جديدة أثناء التنفيذ؟
 * - بعد بدء أول مرحلة يُجمَّد السعر.
 * - المراحل التي بدأت أو اعتُمدت تبقى بعنوانها ونسبتها وترتيبها كما هي.
 */
export function amendmentConflict(stages: Stage[], inForce: AgreementTerms | null, next: AgreementTerms): string | null {
  const started = stages.filter((s) => s.status !== "superseded" && isStarted(s));
  if (!started.length) return null;
  if (inForce && next.price !== inForce.price) return "لا يمكن تغيير السعر بعد بدء أول مرحلة من التنفيذ. أبقِ السعر كما هو وعدّل المراحل التي لم تبدأ فقط.";
  const ms = effectiveMilestones(next);
  for (const s of started) {
    const m = ms[s.position];
    if (!m || m.title !== s.title || m.percent !== s.percent)
      return `المرحلة «${s.title}» بدأت أو اعتُمدت؛ لا يمكن تغيير عنوانها أو نسبتها أو ترتيبها أو حذفها. عدّل المراحل التي لم تبدأ فقط.`;
  }
  return null;
}

/* ───────────── السجل ───────────── */

export async function recordWsEvent(e: { workspaceId: string; requestId: string; action: string; side: string; actorId?: string | null; stageId?: string | null; refId?: string | null; note?: string | null }) {
  const db = await getDb();
  let ip: string | null = null;
  let ua: string | null = null;
  try {
    ip = await clientIp();
    ua = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  } catch {
    // خارج سياق طلب
  }
  await db.insert(schema.workspaceEvents).values({ workspaceId: e.workspaceId, requestId: e.requestId, action: e.action, side: e.side, actorId: e.actorId ?? null, stageId: e.stageId ?? null, refId: e.refId ?? null, note: e.note ?? null, ip, userAgent: ua });
}

/* ───────────── الإنشاء والمزامنة ───────────── */

/** جدول الدفعات التقديري لنسخة سارية (مرة واحدة لكل نسخة) */
async function ensureSchedule(a: Agreement, version: number, terms: AgreementTerms, bp: number) {
  const db = await getDb();
  const ms = effectiveMilestones(terms);
  const amounts = stageAmounts(terms.price, ms);
  await db
    .insert(schema.paymentScheduleItems)
    .values(ms.map((m, i) => ({ agreementId: a.id, requestId: a.requestId, version, position: i, title: m.title, percent: m.percent, gross: amounts[i], commissionBp: bp, ...splitCommission(amounts[i], bp) })))
    .onConflictDoNothing();
}

/**
 * ينشئ مساحة العمل ومراحلها من النسخة السارية (آمن عند التكرار والتزامن).
 * يُستدعى عند اعتماد أول نسخة، وعند فتح الصفحة لاتفاقات اعتُمدت قبل تفعيل الميزة.
 */
export async function ensureWorkspace(a: Agreement): Promise<Workspace | null> {
  if (!a.approvedVersion || a.status !== "approved") return null;
  const db = await getDb();
  const [existing] = await db.select().from(schema.workspaces).where(eq(schema.workspaces.agreementId, a.id)).limit(1);
  if (existing) return existing;
  const v = await versionOf(a.id, a.approvedVersion);
  if (!v) return null;
  const [ws] = await db.insert(schema.workspaces).values({ requestId: a.requestId, agreementId: a.id }).onConflictDoNothing().returning();
  if (!ws) {
    const [again] = await db.select().from(schema.workspaces).where(eq(schema.workspaces.agreementId, a.id)).limit(1);
    return again ?? null;
  }
  const ms = effectiveMilestones(v.terms);
  const amounts = stageAmounts(v.terms.price, ms);
  await db
    .insert(schema.workspaceStages)
    .values(ms.map((m, i) => ({ workspaceId: ws.id, requestId: a.requestId, position: i, title: m.title, percent: m.percent, amount: amounts[i], sourceVersion: v.version })))
    .onConflictDoNothing();
  await ensureSchedule(a, v.version, v.terms, v.commissionBp);
  await recordWsEvent({ workspaceId: ws.id, requestId: a.requestId, action: "created", side: "system", note: `من نسخة الاتفاق ${v.version} — ${ms.length} مرحلة` });
  return ws;
}

/**
 * بعد اعتماد نسخة جديدة أثناء العمل: تُستبدل المراحل التي لم تبدأ فقط، ولا يُطبَّق شيء بأثر رجعي.
 * المرحلة التي بدأت أثناء الاعتماد (تزامن) تبقى كما هي.
 */
export async function syncStages(a: Agreement, version: number) {
  const db = await getDb();
  const [ws] = await db.select().from(schema.workspaces).where(eq(schema.workspaces.agreementId, a.id)).limit(1);
  const v = await versionOf(a.id, version);
  if (!v) return;
  if (!ws) {
    await ensureWorkspace({ ...a, approvedVersion: version, status: "approved" });
    return;
  }
  await ensureSchedule(a, v.version, v.terms, v.commissionBp);
  const S = schema.workspaceStages;
  const active = await db.select().from(S).where(and(eq(S.workspaceId, ws.id), ne(S.status, "superseded"))).orderBy(asc(S.position));
  const ms = effectiveMilestones(v.terms);
  const amounts = stageAmounts(v.terms.price, ms);
  let changed = 0;
  for (let i = 0; i < Math.max(ms.length, active.length ? active[active.length - 1].position + 1 : 0); i++) {
    const cur = active.find((s) => s.position === i);
    const m = ms[i];
    if (cur && m && cur.title === m.title && cur.percent === m.percent && cur.amount === amounts[i]) continue;
    if (cur) {
      if (cur.status !== "pending") continue; // بدأت: لا تتغير
      const [gone] = await db
        .update(S)
        .set({ status: "superseded", supersededAt: new Date(), supersededByVersion: v.version, updatedAt: new Date() })
        .where(and(eq(S.id, cur.id), eq(S.status, "pending")))
        .returning({ id: S.id });
      if (!gone) continue;
      changed++;
    }
    if (m) {
      await db.insert(S).values({ workspaceId: ws.id, requestId: a.requestId, position: i, title: m.title, percent: m.percent, amount: amounts[i], sourceVersion: v.version }).onConflictDoNothing();
      changed++;
    }
  }
  if (changed) await recordWsEvent({ workspaceId: ws.id, requestId: a.requestId, action: "stages_synced", side: "system", note: `نسخة الاتفاق ${v.version}` });
}

/* ───────────── الاستعلامات ───────────── */

export async function getWorkspaceByRequest(requestId: string) {
  const db = await getDb();
  const [w] = await db.select().from(schema.workspaces).where(eq(schema.workspaces.requestId, requestId)).limit(1);
  return w ?? null;
}

export async function getWorkspace(id: string) {
  const db = await getDb();
  const [w] = await db.select().from(schema.workspaces).where(eq(schema.workspaces.id, id)).limit(1);
  return w ?? null;
}

export async function workspaceStages(workspaceId: string, includeSuperseded = false) {
  const db = await getDb();
  const S = schema.workspaceStages;
  return db
    .select()
    .from(S)
    .where(includeSuperseded ? eq(S.workspaceId, workspaceId) : and(eq(S.workspaceId, workspaceId), ne(S.status, "superseded")))
    .orderBy(asc(S.position), asc(S.createdAt));
}

export async function workspaceSubmissions(workspaceId: string) {
  const db = await getDb();
  return db.select().from(schema.workspaceSubmissions).where(eq(schema.workspaceSubmissions.workspaceId, workspaceId)).orderBy(desc(schema.workspaceSubmissions.createdAt));
}

export async function workspaceItems(workspaceId: string) {
  const db = await getDb();
  return db.select().from(schema.workspaceRequests).where(eq(schema.workspaceRequests.workspaceId, workspaceId)).orderBy(desc(schema.workspaceRequests.createdAt));
}

export async function workspaceFiles(workspaceId: string) {
  const db = await getDb();
  return db
    .select({ f: schema.workspaceFiles, uploader: schema.users.fullName })
    .from(schema.workspaceFiles)
    .innerJoin(schema.users, eq(schema.users.id, schema.workspaceFiles.uploadedBy))
    .where(and(eq(schema.workspaceFiles.workspaceId, workspaceId), isNull(schema.workspaceFiles.archivedAt)))
    .orderBy(desc(schema.workspaceFiles.createdAt));
}

export async function workspaceEvents(workspaceId: string) {
  const db = await getDb();
  return db
    .select({ e: schema.workspaceEvents, actor: schema.users.fullName })
    .from(schema.workspaceEvents)
    .leftJoin(schema.users, eq(schema.users.id, schema.workspaceEvents.actorId))
    .where(eq(schema.workspaceEvents.workspaceId, workspaceId))
    .orderBy(desc(schema.workspaceEvents.createdAt));
}

/** محادثة الطرفين: الرسائل على العرض المختار (منذ ما قبل الاتفاق وحتى التنفيذ) */
export async function workspaceThread(proposalId: string) {
  const db = await getDb();
  return db
    .select({ msg: schema.proposalMessages, sender: schema.users.fullName })
    .from(schema.proposalMessages)
    .innerJoin(schema.users, eq(schema.users.id, schema.proposalMessages.senderId))
    .where(eq(schema.proposalMessages.proposalId, proposalId))
    .orderBy(asc(schema.proposalMessages.createdAt));
}

export async function scheduleFor(agreementId: string, version: number) {
  const db = await getDb();
  const P = schema.paymentScheduleItems;
  return db.select().from(P).where(and(eq(P.agreementId, agreementId), eq(P.version, version))).orderBy(asc(P.position));
}

/** الملفات المرتبطة بعدة عناصر (للعرض) */
export async function filesByIds(ids: string[]) {
  if (!ids.length) return [];
  const db = await getDb();
  return db.select().from(schema.workspaceFiles).where(inArray(schema.workspaceFiles.id, ids));
}
