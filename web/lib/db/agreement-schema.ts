import { bigint, index, integer, jsonb, pgEnum, pgTable, serial, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./schema";
import { marketRequests, proposals } from "./market-request-schema";

/**
 * المرحلة 4 — الجزء الأول: الاتفاق بين العميل ومقدم الخدمة بعد اختيار العرض.
 * - اتفاق واحد لكل طلب، وكل تعديل نسخة جديدة لا تُعدَّل بعد إنشائها.
 * - النسخة لا تصبح سارية إلا بموافقة الطرفين على نصها نفسه (البصمة termsHash).
 * - سجل الأحداث يحفظ كل موافقة ورفض واقتراح مع الوقت والجهاز.
 */

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/** مرحلة دفع/تنفيذ ضمن الاتفاق (نسبة من السعر) */
export type AgreementMilestone = { title: string; percent: number };

export type AgreementTerms = {
  /** نطاق العمل */
  scope: string;
  price: number;
  durationDays: number;
  startDate: string | null;
  deliveryDate: string | null;
  deliverables: string[];
  deliveryFiles: string;
  revisionsIncluded: number;
  exclusions: string;
  paymentTerms: string;
  /** مراحل التنفيذ (اختيارية — مجموع النسب 100) */
  milestones: AgreementMilestone[];
  notes: string;
};

/** pending: لا توجد نسخة سارية بعد · approved: توجد نسخة سارية · cancelled */
export const agreementStatus = pgEnum("agreement_status", ["pending", "approved", "cancelled"]);
/** pending: بانتظار موافقة الطرفين · approved: وافق الطرفان · rejected · superseded: حلّت محلها نسخة أحدث */
export const agreementVersionStatus = pgEnum("agreement_version_status", ["pending", "approved", "rejected", "superseded"]);

export const agreements = pgTable(
  "agreements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** رقم مقروء (AG-…) */
    number: serial("number").notNull().unique(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => marketRequests.id),
    proposalId: uuid("proposal_id")
      .notNull()
      .references(() => proposals.id),
    clientId: uuid("client_id")
      .notNull()
      .references(() => users.id),
    providerType: text("provider_type").notNull(),
    providerId: uuid("provider_id").notNull(),
    status: agreementStatus("status").notNull().default("pending"),
    /** رقم آخر نسخة أُنشئت */
    currentVersion: integer("current_version").notNull().default(1),
    /** رقم النسخة السارية (وافق عليها الطرفان) */
    approvedVersion: integer("approved_version"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [uniqueIndex("agreements_request_uq").on(t.requestId), index("agreements_provider_idx").on(t.providerType, t.providerId), index("agreements_client_idx").on(t.clientId)],
);

export const agreementVersions = pgTable(
  "agreement_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agreementId: uuid("agreement_id")
      .notNull()
      .references(() => agreements.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    terms: jsonb("terms").$type<AgreementTerms>().notNull(),
    /** بصمة SHA-256 لنص الشروط — الموافقة تُسجَّل على هذه البصمة تحديداً */
    termsHash: text("terms_hash").notNull(),
    /** عمولة المنصة (نقاط أساس) — بين المنصة ومقدم الخدمة، لا تظهر في ملف الاتفاق */
    commissionBp: integer("commission_bp").notNull(),
    /** system (من العرض المقبول) | client | provider */
    proposedSide: text("proposed_side").notNull(),
    proposedBy: uuid("proposed_by").references(() => users.id),
    changeNote: text("change_note"),
    status: agreementVersionStatus("status").notNull().default("pending"),
    clientApprovedAt: timestamp("client_approved_at", { withTimezone: true }),
    clientApprovedBy: uuid("client_approved_by").references(() => users.id),
    providerApprovedAt: timestamp("provider_approved_at", { withTimezone: true }),
    providerApprovedBy: uuid("provider_approved_by").references(() => users.id),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    rejectedAt: timestamp("rejected_at", { withTimezone: true }),
    rejectedBy: uuid("rejected_by").references(() => users.id),
    rejectedSide: text("rejected_side"),
    rejectReason: text("reject_reason"),
    /** ملف PDF النهائي للنسخة المعتمدة */
    pdfKey: text("pdf_key"),
    pdfSha256: text("pdf_sha256"),
    pdfPages: integer("pdf_pages"),
    pdfSize: bigint("pdf_size", { mode: "number" }),
    pdfError: text("pdf_error"),
    createdAt,
  },
  (t) => [uniqueIndex("agreement_versions_uq").on(t.agreementId, t.version)],
);

/** سجل أحداث الاتفاق (إضافة فقط) */
export const agreementEvents = pgTable(
  "agreement_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agreementId: uuid("agreement_id")
      .notNull()
      .references(() => agreements.id, { onDelete: "cascade" }),
    version: integer("version"),
    /** created | proposed | approved | rejected | in_force | pdf_generated | pdf_failed | pdf_downloaded */
    action: text("action").notNull(),
    /** client | provider | system | admin */
    side: text("side").notNull(),
    actorId: uuid("actor_id").references(() => users.id),
    termsHash: text("terms_hash"),
    note: text("note"),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt,
  },
  (t) => [index("agreement_events_idx").on(t.agreementId, t.createdAt)],
);
