import { sql } from "drizzle-orm";
import { check, index, integer, pgEnum, pgTable, serial, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./schema";
import { marketRequests } from "./market-request-schema";
import { workspaces } from "./workspace-schema";

/**
 * المرحلة 4 — الجزء الثالث: التقييمات والنزاعات والاطلاع الاستثنائي للإدارة.
 * - التقييم: واحد لكل طرف لكل طلب مكتمل، لا يُعدَّل ولا يُحذف (مشغّل في القاعدة).
 * - النزاع: يجمّد الطلب (الحالة disputed) ويحفظ الحالة السابقة. الشكوى لا تغيّر حالة الطلب.
 * - الأدلة: بيانات الطرفين ورسائلهم وملفاتهم لا تُعدَّل ولا تُحذف (مشغّلات في القاعدة).
 * - اطلاع الإدارة: لا يتم إلا عبر نزاع/شكوى قائمة، ويُسجَّل الموظف والسبب والوقت والجهاز في سجل لا يُعدَّل.
 */

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/** تقييم متبادل بعد إكمال الطلب: العميل يقيّم مقدم الخدمة، ومقدم الخدمة يقيّم العميل */
export const marketReviews = pgTable(
  "market_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => marketRequests.id),
    /** client | provider */
    raterSide: text("rater_side").notNull(),
    raterId: uuid("rater_id")
      .notNull()
      .references(() => users.id),
    /** المُقيَّم: engineer | company | client */
    rateeType: text("ratee_type").notNull(),
    rateeId: uuid("ratee_id").notNull(),
    rating: integer("rating").notNull(),
    comment: text("comment").notNull().default(""),
    createdAt,
  },
  (t) => [
    uniqueIndex("market_reviews_side_uq").on(t.requestId, t.raterSide),
    index("market_reviews_ratee_idx").on(t.rateeType, t.rateeId, t.createdAt),
    check("market_reviews_rating_ck", sql`${t.rating} between 1 and 5`),
  ],
);

/** open: مفتوح · under_review: قيد المراجعة لدى الإدارة · resolved: صدر القرار · withdrawn: سحبه صاحبه */
export const disputeStatus = pgEnum("dispute_status", ["open", "under_review", "resolved", "withdrawn"]);

export const disputes = pgTable(
  "disputes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** رقم مقروء (DS-…) */
    number: serial("number").notNull().unique(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => marketRequests.id),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    /** dispute: يجمّد الطلب · complaint: شكوى لا تغيّر حالة الطلب */
    kind: text("kind").notNull(),
    /** quality | delay | scope | conduct | other */
    category: text("category").notNull(),
    openedBy: uuid("opened_by")
      .notNull()
      .references(() => users.id),
    /** client | provider */
    openedSide: text("opened_side").notNull(),
    description: text("description").notNull(),
    desiredOutcome: text("desired_outcome").notNull().default(""),
    status: disputeStatus("status").notNull().default("open"),
    /** حالة الطلب قبل فتح النزاع (للعودة إليها) */
    previousRequestStatus: text("previous_request_status"),
    /** continue | complete | cancel | none (للشكوى) */
    resolution: text("resolution"),
    resolutionNote: text("resolution_note"),
    resolvedBy: uuid("resolved_by").references(() => users.id),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt,
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("disputes_request_idx").on(t.requestId),
    index("disputes_status_idx").on(t.status, t.createdAt),
    // نزاع واحد فعّال (يجمّد الطلب) لكل طلب
    uniqueIndex("disputes_active_uq").on(t.requestId).where(sql`kind = 'dispute' and status in ('open','under_review')`),
  ],
);

/** إفادات الأطراف وقرارات الإدارة على النزاع — إضافة فقط */
export const disputeMessages = pgTable(
  "dispute_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    disputeId: uuid("dispute_id")
      .notNull()
      .references(() => disputes.id),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id),
    /** client | provider | admin */
    side: text("side").notNull(),
    body: text("body").notNull(),
    createdAt,
  },
  (t) => [index("dispute_messages_idx").on(t.disputeId, t.createdAt)],
);

/** سجل الاطلاع الاستثنائي للإدارة — إضافة فقط */
export const disputeAccessLog = pgTable(
  "dispute_access_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    disputeId: uuid("dispute_id")
      .notNull()
      .references(() => disputes.id),
    adminId: uuid("admin_id")
      .notNull()
      .references(() => users.id),
    /** grant: فتح اطلاع بسبب · view: عرض الأدلة · download: تنزيل ملف · action: قرار */
    action: text("action").notNull(),
    reason: text("reason").notNull(),
    /** الملف المنزّل أو العنصر المعني */
    refId: uuid("ref_id"),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt,
  },
  (t) => [index("dispute_access_idx").on(t.disputeId, t.createdAt), index("dispute_access_admin_idx").on(t.adminId, t.createdAt)],
);
