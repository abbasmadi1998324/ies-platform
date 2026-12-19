import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* ───────────── التعدادات ───────────── */

export const userRole = pgEnum("user_role", ["client", "engineer", "admin"]);

export const requestStatus = pgEnum("request_status", [
  "draft",
  "submitted",
  "pending_screening",
  "info_required",
  "pending_quote",
  "pending_client_approval",
  "assigning",
  "in_progress",
  "pending_qa",
  "ready_for_delivery",
  "delivered",
  "revision_requested",
  "completed",
  "cancelled",
]);

export const messageVisibility = pgEnum("message_visibility", ["client", "internal"]);
export const documentCategory = pgEnum("document_category", ["input", "deliverable"]);
export const fileStatus = pgEnum("file_status", ["pending", "ready", "rejected"]);
export const quoteStatus = pgEnum("quote_status", ["sent", "accepted", "rejected", "withdrawn"]);
export const deliverableStatus = pgEnum("deliverable_status", [
  "draft",
  "qa_pending",
  "returned",
  "released",
  "accepted",
  "revision_requested",
]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
};

/* ───────────── المستخدمون والجلسات ───────────── */

/**
 * نوع الحساب في سوق الخدمات (منفصل عن role):
 * role يبقى لصلاحيات المنصة الداخلية (admin) وللنموذج السابق (engineer = مهندس فريق المنصة).
 * null = حساب قديم أو لم يختر نوعه بعد.
 */
export const accountType = pgEnum("account_type", ["customer", "engineer", "company"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  phone: text("phone").unique(), // E.164: +9647XXXXXXXXX — فارغ لحساب الضيف قبل إدخال رقمه
  fullName: text("full_name"),
  email: text("email"),
  governorate: text("governorate"),
  role: userRole("role").notNull().default("client"),
  isActive: boolean("is_active").notNull().default(true),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  /** سوق الخدمات: كلمة مرور فردية مشفرة (scrypt) — null للحسابات القديمة */
  passwordHash: text("password_hash"),
  accountType: accountType("account_type"),
  /** المدينة (الملف العام للعميل لا يُعرض) */
  city: text("city"),
  /** يُلزم المستخدم بتغيير كلمة المرور عند الدخول التالي (بعد إعادة تعيينها من الإدارة) */
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }),
  termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
  /** وقت إثبات ملكية رقم الهاتف برمز OTP — شرط للتسجيل النهائي والصلاحيات الحساسة */
  phoneVerifiedAt: timestamp("phone_verified_at", { withTimezone: true }),
  ...timestamps,
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    userAgent: text("user_agent"),
    ip: text("ip"),
    ...timestamps,
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/** رموز التحقق — تُستخدم فقط مع مزوّد التطوير المحلي (Twilio Verify يدير رموزه بنفسه) */
export const otpCodes = pgTable(
  "otp_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    phone: text("phone").notNull(),
    codeHash: text("code_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    /** الغرض: register | reset | legacy_claim | verify_phone | login — الرمز لا يصلح لغير غرضه */
    purpose: text("purpose").notNull().default("login"),
    /** المزوّد الذي أرسل الرمز (console للتطوير فقط) */
    provider: text("provider"),
    ip: text("ip"),
    ...timestamps,
  },
  (t) => [index("otp_phone_idx").on(t.phone), index("otp_phone_purpose_idx").on(t.phone, t.purpose, t.createdAt)],
);

/** سجل محاولات المصادقة — لتحديد المعدّل (Rate limiting) */
export const authAttempts = pgTable(
  "auth_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    phone: text("phone").notNull(),
    ip: text("ip"),
    kind: text("kind").notNull(), // send | verify_fail | verify_ok
    ...timestamps,
  },
  (t) => [index("auth_attempts_phone_idx").on(t.phone, t.createdAt), index("auth_attempts_ip_idx").on(t.ip, t.createdAt)],
);

/* ───────────── الطلبات ───────────── */

export const serviceRequests = pgTable(
  "service_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: text("number").unique(), // يُولَّد عند الإرسال
    serviceCode: text("service_code").notNull(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => users.id),
    status: requestStatus("status").notNull().default("draft"),
    formVersion: integer("form_version").notNull(),
    formData: jsonb("form_data").$type<Record<string, unknown>>().notNull().default({}),
    currentStep: integer("current_step").notNull().default(0),
    title: text("title"),
    governorate: text("governorate"),
    engineerId: uuid("engineer_id").references(() => users.id),
    dueDate: timestamp("due_date", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledReason: text("cancelled_reason"),
    ...timestamps,
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("requests_client_idx").on(t.clientId),
    index("requests_engineer_idx").on(t.engineerId),
    index("requests_status_idx").on(t.status),
  ],
);

/** عدّاد أرقام الطلبات لكل بادئة وسنة */
export const requestCounters = pgTable(
  "request_counters",
  {
    prefix: text("prefix").notNull(),
    year: integer("year").notNull(),
    lastValue: integer("last_value").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.prefix, t.year] })],
);

export const requestEvents = pgTable(
  "request_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => serviceRequests.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    fromStatus: requestStatus("from_status"),
    toStatus: requestStatus("to_status"),
    actorId: uuid("actor_id").references(() => users.id),
    message: text("message"),
    visibleToClient: boolean("visible_to_client").notNull().default(true),
    ...timestamps,
  },
  (t) => [index("events_request_idx").on(t.requestId, t.createdAt)],
);

export const requestMessages = pgTable(
  "request_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => serviceRequests.id, { onDelete: "cascade" }),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => users.id),
    body: text("body").notNull(),
    visibility: messageVisibility("visibility").notNull().default("client"),
    ...timestamps,
  },
  (t) => [index("messages_request_idx").on(t.requestId, t.createdAt)],
);

/* ───────────── الملفات ───────────── */

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => serviceRequests.id, { onDelete: "cascade" }),
    slotKey: text("slot_key").notNull(),
    category: documentCategory("category").notNull().default("input"),
    deliverableId: uuid("deliverable_id"),
    title: text("title").notNull(),
    currentVersion: integer("current_version").notNull().default(1),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: uuid("deleted_by").references(() => users.id),
    ...timestamps,
  },
  (t) => [index("documents_request_idx").on(t.requestId)],
);

export const documentVersions = pgTable(
  "document_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    storageKey: text("storage_key").notNull().unique(),
    originalName: text("original_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    sha256: text("sha256"),
    status: fileStatus("status").notNull().default("pending"),
    rejectReason: text("reject_reason"),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("doc_version_unique").on(t.documentId, t.version)],
);

/* ───────────── عروض الأسعار والمخرجات ───────────── */

export const quotes = pgTable("quotes", {
  id: uuid("id").primaryKey().defaultRandom(),
  requestId: uuid("request_id")
    .notNull()
    .references(() => serviceRequests.id, { onDelete: "cascade" }),
  amountIqd: bigint("amount_iqd", { mode: "number" }).notNull(),
  durationDays: integer("duration_days").notNull(),
  note: text("note"),
  validUntil: timestamp("valid_until", { withTimezone: true }),
  status: quoteStatus("status").notNull().default("sent"),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => users.id),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  decisionNote: text("decision_note"),
  ...timestamps,
});

export const deliverables = pgTable("deliverables", {
  id: uuid("id").primaryKey().defaultRandom(),
  requestId: uuid("request_id")
    .notNull()
    .references(() => serviceRequests.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  status: deliverableStatus("status").notNull().default("draft"),
  note: text("note"),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => users.id),
  qaBy: uuid("qa_by").references(() => users.id),
  qaAt: timestamp("qa_at", { withTimezone: true }),
  qaNote: text("qa_note"),
  releasedAt: timestamp("released_at", { withTimezone: true }),
  clientFeedback: text("client_feedback"),
  clientDecisionAt: timestamp("client_decision_at", { withTimezone: true }),
  ...timestamps,
});

/* ───────────── مخرجات الخدمات المنظمة ───────────── */

/** بنود جدول الكميات (حصر الكميات) */
export const quantityItems = pgTable(
  "quantity_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => serviceRequests.id, { onDelete: "cascade" }),
    itemNo: text("item_no").notNull(),
    description: text("description").notNull(),
    unit: text("unit").notNull(),
    quantity: numeric("quantity", { precision: 18, scale: 3 }).notNull(),
    location: text("location"),
    drawingRef: text("drawing_ref"),
    measurementBasis: text("measurement_basis"),
    assumptions: text("assumptions"),
    notes: text("notes"),
    wastePct: numeric("waste_pct", { precision: 6, scale: 2 }),
    unitPrice: numeric("unit_price", { precision: 18, scale: 2 }),
    sortOrder: integer("sort_order").notNull().default(0),
    createdBy: uuid("created_by").references(() => users.id),
    ...timestamps,
  },
  (t) => [index("qitems_request_idx").on(t.requestId, t.sortOrder)],
);

/** ملاحظات مراجعة التصاميم */
export const reviewComments = pgTable(
  "review_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => serviceRequests.id, { onDelete: "cascade" }),
    commentNo: integer("comment_no").notNull(),
    discipline: text("discipline").notNull(),
    drawingRef: text("drawing_ref"),
    description: text("description").notNull(),
    severity: text("severity").notNull(), // critical | high | medium | low
    impact: text("impact"),
    recommendation: text("recommendation"),
    resolutionStatus: text("resolution_status").notNull().default("open"),
    createdBy: uuid("created_by").references(() => users.id),
    ...timestamps,
  },
  (t) => [index("rcomments_request_idx").on(t.requestId, t.commentNo)],
);

/* ───────────── الإشعارات والسجل ───────────── */

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    link: text("link"),
    requestId: uuid("request_id").references(() => serviceRequests.id, { onDelete: "cascade" }),
    readAt: timestamp("read_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)],
);

/* ───────────── العقود (منشئ العقود) ───────────── */

export const contractStatus = pgEnum("contract_status", ["draft", "issued"]);

/** عقد يُعدّه المستخدم بين صاحب العمل والمقاول — المنصة ليست طرفاً فيه ولا تراجعه */
export const contracts = pgTable(
  "contracts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: text("number").unique(), // CT-YYYY-NNNNN — يُحدد عند أول إصدار
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id),
    type: text("type").notNull(),
    status: contractStatus("status").notNull().default("draft"),
    title: text("title"),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(),
    currentStep: integer("current_step").notNull().default(0),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [index("contracts_owner_idx").on(t.ownerId, t.updatedAt)],
);

/** كل إصدار للعقد نسخة مستقلة (ملف PDF + لقطة البيانات) لا تُعدّل */
export const contractVersions = pgTable(
  "contract_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractId: uuid("contract_id")
      .notNull()
      .references(() => contracts.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    storageKey: text("storage_key").notNull(),
    sha256: text("sha256").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    pages: integer("pages").notNull(),
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
    createdBy: uuid("created_by").references(() => users.id),
    ...timestamps,
  },
  (t) => [uniqueIndex("contract_versions_uq").on(t.contractId, t.version)],
);

export type Contract = typeof contracts.$inferSelect;

/* ───────────── حصر الكميات التقديري ───────────── */

/** تقرير حصر تقديري صادر — لقطة كاملة (المدخلات + النتائج + المعدلات المستخدمة) لا تتغير بتعديل المكتبة لاحقاً */
export const takeoffEstimates = pgTable(
  "takeoff_estimates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: text("number").notNull().unique(), // QE-YYYY-NNNNN
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    input: jsonb("input").$type<Record<string, unknown>>().notNull(),
    result: jsonb("result").$type<Record<string, unknown>>().notNull(),
    rates: jsonb("rates").$type<Record<string, unknown>[]>().notNull(),
    ratesFingerprint: text("rates_fingerprint").notNull(),
    engineVersion: text("engine_version").notNull(),
    ...timestamps,
  },
  (t) => [index("takeoff_estimates_owner_idx").on(t.ownerId, t.createdAt)],
);

/** تعديلات الإدارة على مكتبة المعدلات (فوق القيم الابتدائية في lib/takeoff/rates.ts) */
export const takeoffRates = pgTable("takeoff_rates", {
  key: text("key").primaryKey(),
  params: jsonb("params").$type<Record<string, number>>().notNull(),
  wastePct: doublePrecision("waste_pct").notNull(),
  source: text("source").notNull(),
  approved: boolean("approved").notNull().default(false),
  version: integer("version").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** سجل تعديلات المعدلات — إضافة فقط */
export const takeoffRateHistory = pgTable(
  "takeoff_rate_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull(),
    version: integer("version").notNull(),
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
    note: text("note"),
    changedBy: uuid("changed_by").references(() => users.id),
    ...timestamps,
  },
  (t) => [index("takeoff_rate_history_key_idx").on(t.key, t.version)],
);

/**
 * المخطط المعماري المرفوع لمسار «حصر كميات بمخططات محدودة» (شرط لإصدار الحصر)
 * مع نتيجة آخر استخراج آلي للفضاءات. الملف نفسه في التخزين الخاص.
 */
export const takeoffPlans = pgTable(
  "takeoff_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id),
    fileName: text("file_name").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    storageKey: text("storage_key").notNull(),
    /** عدد محاولات الاستخراج الآلي (لكل محاولة كلفة) */
    extractCount: integer("extract_count").notNull().default(0),
    extraction: jsonb("extraction").$type<Record<string, unknown>>(),
    extractedAt: timestamp("extracted_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("takeoff_plans_owner_idx").on(t.ownerId, t.createdAt)],
);

export type TakeoffEstimate = typeof takeoffEstimates.$inferSelect;

/** سجل العمليات — إضافة فقط */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    data: jsonb("data").$type<Record<string, unknown>>(),
    ip: text("ip"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [index("audit_entity_idx").on(t.entityType, t.entityId), index("audit_created_idx").on(t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type ServiceRequest = typeof serviceRequests.$inferSelect;
export type RequestStatus = (typeof requestStatus.enumValues)[number];
export type UserRole = (typeof userRole.enumValues)[number];

/* ───────────── سوق الخدمات الهندسية ───────────── */
export * from "./market-schema";
export * from "./market-request-schema";
export * from "./agreement-schema";
export * from "./workspace-schema";
export * from "./finance-schema";
export * from "./completion-schema";
export * from "./tools-schema";
export * from "./jobs-schema";
