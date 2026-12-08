import { bigint, index, integer, jsonb, pgEnum, pgTable, serial, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./schema";
import { services } from "./market-schema";
import type { FormField } from "@/lib/forms/types";

/**
 * المرحلة 3 من السوق: الطلبات والعروض.
 * أسماء جديدة (market_requests / proposals) حتى لا تمس جداول النموذج السابق (service_requests / quotes).
 * المبالغ بالدينار العراقي كأعداد صحيحة.
 */

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/** تعريف حقول نموذج الطلب لكل نوع خدمة (services.form_key) — تُعدَّل من قاعدة البيانات لا من الكود */
export const requestForms = pgTable("request_forms", {
  key: text("key").primaryKey(),
  title: text("title").notNull(),
  intro: text("intro").notNull().default(""),
  fields: jsonb("fields").$type<FormField[]>().notNull().default([]),
  /** إرشاد للملفات المطلوب رفعها */
  filesHint: text("files_hint").notNull().default(""),
  updatedAt,
});

/** حالات الطلب الثماني عشرة (من المواصفات). المرحلة 3 تستخدم: مسودة → منشور → يستقبل عروضاً → تفاوض/اختيار → بانتظار الاتفاق، والإلغاء */
export const marketRequestStatus = pgEnum("market_request_status", [
  "draft",
  "pending_review",
  "published",
  "receiving_proposals",
  "negotiating",
  "awaiting_selection",
  "awaiting_agreement",
  "awaiting_client_approval",
  "awaiting_provider_approval",
  "awaiting_payment",
  "paid",
  "in_progress",
  "awaiting_client_review",
  "revision_requested",
  "delivered",
  "completed",
  "cancelled",
  "disputed",
]);

export const marketRequests = pgTable(
  "market_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** رقم مقروء للطلب (MR-…) */
    number: serial("number").notNull().unique(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => users.id),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    /** إجابات حقول نموذج الخدمة (حسب request_forms) */
    answers: jsonb("answers").$type<Record<string, string | string[]>>().notNull().default({}),
    /** remote | onsite */
    deliveryMode: text("delivery_mode").notNull().default("remote"),
    governorate: text("governorate"),
    city: text("city"),
    budgetMin: bigint("budget_min", { mode: "number" }),
    budgetMax: bigint("budget_max", { mode: "number" }),
    /** التاريخ المتوقع للتسليم (YYYY-MM-DD) */
    desiredDate: text("desired_date"),
    status: marketRequestStatus("status").notNull().default("draft"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** العرض المختار */
    acceptedProposalId: uuid("accepted_proposal_id"),
    cancelReason: text("cancel_reason"),
    proposalCount: integer("proposal_count").notNull().default(0),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("market_requests_client_idx").on(t.clientId, t.createdAt),
    index("market_requests_service_status_idx").on(t.serviceId, t.status),
    index("market_requests_status_idx").on(t.status),
  ],
);

/** ملفات الطلب (مخططات، صور، تقارير) — خاصة: يراها العميل ومقدمو الخدمة المطابقون والإدارة فقط */
export const marketRequestFiles = pgTable(
  "market_request_files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => marketRequests.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    storageKey: text("storage_key").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id),
    /** إخفاء بدل الحذف */
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [index("market_request_files_req_idx").on(t.requestId)],
);

/** سجل تغيّر حالة الطلب (من، متى، لماذا) */
export const marketRequestLog = pgTable(
  "market_request_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => marketRequests.id, { onDelete: "cascade" }),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    note: text("note"),
    actorId: uuid("actor_id").references(() => users.id),
    createdAt,
  },
  (t) => [index("market_request_log_req_idx").on(t.requestId, t.createdAt)],
);

export const proposalStatus = pgEnum("proposal_status", ["submitted", "revision_requested", "accepted", "rejected", "not_selected", "withdrawn"]);

export type ProposalTerms = {
  price: number;
  durationDays: number;
  startDate: string | null;
  deliveryDate: string | null;
  description: string;
  deliverables: string[];
  deliveryFiles: string;
  revisionsIncluded: number;
  exclusions: string;
  paymentTerms: string;
  notes: string;
};

/** عرض مقدم الخدمة على طلب — عرض واحد لكل مقدم خدمة على الطلب، والتعديلات تُحفظ كنسخ */
export const proposals = pgTable(
  "proposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => marketRequests.id, { onDelete: "cascade" }),
    /** engineer: معرف المستخدم · company: معرف الشركة */
    providerType: text("provider_type").notNull(),
    providerId: uuid("provider_id").notNull(),
    submittedBy: uuid("submitted_by")
      .notNull()
      .references(() => users.id),
    price: bigint("price", { mode: "number" }).notNull(),
    durationDays: integer("duration_days").notNull(),
    startDate: text("start_date"),
    deliveryDate: text("delivery_date"),
    description: text("description").notNull(),
    deliverables: text("deliverables").array().notNull().default([]),
    deliveryFiles: text("delivery_files").notNull().default(""),
    revisionsIncluded: integer("revisions_included").notNull().default(0),
    exclusions: text("exclusions").notNull().default(""),
    paymentTerms: text("payment_terms").notNull().default(""),
    notes: text("notes").notNull().default(""),
    /** نسبة عمولة المنصة وقت تقديم العرض (للشفافية) */
    commissionBp: integer("commission_bp").notNull(),
    status: proposalStatus("status").notNull().default("submitted"),
    version: integer("version").notNull().default(1),
    /** ملاحظة العميل (طلب التعديل أو سبب الرفض) */
    clientNote: text("client_note"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [
    uniqueIndex("proposals_request_provider_uq").on(t.requestId, t.providerType, t.providerId),
    index("proposals_provider_idx").on(t.providerType, t.providerId),
  ],
);

/** نسخ العرض السابقة (كل تعديل يحفظ النسخة قبله) */
export const proposalVersions = pgTable(
  "proposal_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    terms: jsonb("terms").$type<ProposalTerms>().notNull(),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt,
  },
  (t) => [index("proposal_versions_proposal_idx").on(t.proposalId, t.version)],
);

/** أسئلة واستفسارات العرض بين العميل ومقدم الخدمة (مرتبطة بالطلب والعرض) */
export const proposalMessages = pgTable(
  "proposal_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id, { onDelete: "cascade" }),
    requestId: uuid("request_id")
      .notNull()
      .references(() => marketRequests.id, { onDelete: "cascade" }),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => users.id),
    /** client | provider */
    side: text("side").notNull(),
    body: text("body").notNull(),
    /** مساحة العمل: ربط اختياري للرسالة بمرحلة تنفيذ (workspace_stages) */
    stageId: uuid("stage_id"),
    createdAt,
  },
  (t) => [index("proposal_messages_proposal_idx").on(t.proposalId, t.createdAt)],
);
