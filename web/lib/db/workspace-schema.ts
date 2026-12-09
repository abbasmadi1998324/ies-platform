import { sql } from "drizzle-orm";
import { bigint, index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./schema";
import { marketRequests } from "./market-request-schema";
import { agreements } from "./agreement-schema";

/**
 * المرحلة 4 — الجزء الثاني: مساحة العمل الخاصة بكل طلب بعد اعتماد الاتفاق.
 * - مساحة واحدة لكل طلب، لا يصل إليها إلا العميل ومقدم الخدمة المختار.
 * - المراحل تُنشأ من مراحل النسخة السارية من الاتفاق، ومبلغ كل مرحلة يُثبَّت عند إنشائها.
 * - لا يُحذف أي صف: المرحلة غير المبدوءة التي غيّرها اتفاق لاحق تصبح «مستبدلة».
 * - المحادثة تستخدم جدول proposal_messages الموجود (نفس الطرفين ونفس العرض المختار).
 */

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const at = (name: string) => timestamp(name, { withTimezone: true });
const by = (name: string) => uuid(name).references(() => users.id);

export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => marketRequests.id),
    agreementId: uuid("agreement_id")
      .notNull()
      .references(() => agreements.id),
    /** إذن العميل الصريح بالبدء (الدفع الإلكتروني غير مفعّل) */
    startAuthorizedAt: at("start_authorized_at"),
    startAuthorizedBy: by("start_authorized_by"),
    /** إعلان مقدم الخدمة بدء التنفيذ */
    startedAt: at("started_at"),
    startedBy: by("started_by"),
    /** نسخة الاتفاق السارية لحظة بدء التنفيذ */
    startedOnVersion: integer("started_on_version"),
    /** عدد طلبات التعديل المستخدمة (مقابل التعديلات المشمولة في الاتفاق) — يُزاد بتحديث مشروط */
    changeRequestsUsed: integer("change_requests_used").notNull().default(0),
    /** إكمال الطلب (قبول العميل للتسليم النهائي أو قرار الإدارة في نزاع) */
    completedAt: at("completed_at"),
    completedBy: by("completed_by"),
    createdAt,
    updatedAt,
  },
  (t) => [uniqueIndex("workspaces_request_uq").on(t.requestId), uniqueIndex("workspaces_agreement_uq").on(t.agreementId)],
);

/** pending: لم تبدأ · in_progress · submitted: سُلّمت للمراجعة · approved: اعتمدها العميل · superseded: استبدلها اتفاق لاحق قبل أن تبدأ */
export const workspaceStageStatus = pgEnum("workspace_stage_status", ["pending", "in_progress", "submitted", "approved", "superseded"]);

export const workspaceStages = pgTable(
  "workspace_stages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    requestId: uuid("request_id")
      .notNull()
      .references(() => marketRequests.id),
    /** الترتيب (من 0) كما في مراحل الاتفاق */
    position: integer("position").notNull(),
    title: text("title").notNull(),
    percent: integer("percent").notNull(),
    /** مبلغ المرحلة المثبّت عند إنشائها (دينار) — لا يتغير بأثر رجعي */
    amount: bigint("amount", { mode: "number" }).notNull(),
    /** نسخة الاتفاق التي أنشأت المرحلة */
    sourceVersion: integer("source_version").notNull(),
    status: workspaceStageStatus("status").notNull().default("pending"),
    startedAt: at("started_at"),
    startedBy: by("started_by"),
    submittedAt: at("submitted_at"),
    submittedBy: by("submitted_by"),
    approvedAt: at("approved_at"),
    approvedBy: by("approved_by"),
    supersededAt: at("superseded_at"),
    supersededByVersion: integer("superseded_by_version"),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("workspace_stages_ws_idx").on(t.workspaceId, t.position),
    // مرحلة فعّالة واحدة فقط لكل ترتيب (يمنع التكرار عند التزامن)
    uniqueIndex("workspace_stages_active_uq").on(t.workspaceId, t.position).where(sql`status <> 'superseded'`),
  ],
);

/** تسليم: مرحلة الآن، و«نهائي» في الجزء الثالث */
export const workspaceSubmissionStatus = pgEnum("workspace_submission_status", ["pending", "approved", "rejected"]);

export const workspaceSubmissions = pgTable(
  "workspace_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    stageId: uuid("stage_id").references(() => workspaceStages.id),
    /** stage | final */
    kind: text("kind").notNull().default("stage"),
    note: text("note").notNull().default(""),
    submittedBy: uuid("submitted_by")
      .notNull()
      .references(() => users.id),
    status: workspaceSubmissionStatus("status").notNull().default("pending"),
    decidedAt: at("decided_at"),
    decidedBy: by("decided_by"),
    decisionNote: text("decision_note"),
    createdAt,
  },
  (t) => [index("workspace_submissions_ws_idx").on(t.workspaceId, t.createdAt), index("workspace_submissions_stage_idx").on(t.stageId)],
);

/** طلبات التوضيح والتعديل من العميل */
export const workspaceRequestStatus = pgEnum("workspace_request_status", ["open", "answered", "accepted", "withdrawn"]);

export const workspaceRequests = pgTable(
  "workspace_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    stageId: uuid("stage_id").references(() => workspaceStages.id),
    /** clarification | change */
    kind: text("kind").notNull(),
    body: text("body").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    status: workspaceRequestStatus("status").notNull().default("open"),
    /** آخر رد من مقدم الخدمة (الردود السابقة محفوظة في السجل الزمني) */
    response: text("response"),
    respondedAt: at("responded_at"),
    respondedBy: by("responded_by"),
    /** عدد مرات رفض العميل للرد وإعادة فتح الطلب */
    rejections: integer("rejections").notNull().default(0),
    closedAt: at("closed_at"),
    closedBy: by("closed_by"),
    createdAt,
    updatedAt,
  },
  (t) => [index("workspace_requests_ws_idx").on(t.workspaceId, t.createdAt)],
);

/** ملفات مساحة العمل — خاصة بالطرفين. الإخفاء بدل الحذف، والملف المرتبط بتسليم لا يُخفى (دليل) */
export const workspaceFiles = pgTable(
  "workspace_files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    requestId: uuid("request_id")
      .notNull()
      .references(() => marketRequests.id),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id),
    /** client | provider */
    side: text("side").notNull(),
    fileName: text("file_name").notNull(),
    storageKey: text("storage_key").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    stageId: uuid("stage_id").references(() => workspaceStages.id),
    messageId: uuid("message_id"),
    submissionId: uuid("submission_id").references(() => workspaceSubmissions.id),
    requestItemId: uuid("request_item_id").references(() => workspaceRequests.id),
    /** دليل مرفق بنزاع أو شكوى (disputes) */
    disputeId: uuid("dispute_id"),
    archivedAt: at("archived_at"),
    createdAt,
  },
  (t) => [index("workspace_files_ws_idx").on(t.workspaceId, t.createdAt), index("workspace_files_stage_idx").on(t.stageId)],
);

/** السجل الزمني الموحّد (إضافة فقط) */
export const workspaceEvents = pgTable(
  "workspace_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    requestId: uuid("request_id")
      .notNull()
      .references(() => marketRequests.id),
    action: text("action").notNull(),
    /** client | provider | system */
    side: text("side").notNull(),
    actorId: by("actor_id"),
    stageId: uuid("stage_id"),
    /** معرّف العنصر المرتبط (رسالة، ملف، تسليم، طلب تعديل) */
    refId: uuid("ref_id"),
    note: text("note"),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt,
  },
  (t) => [index("workspace_events_ws_idx").on(t.workspaceId, t.createdAt)],
);
