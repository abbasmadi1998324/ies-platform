import { sql } from "drizzle-orm";
import { check, date, doublePrecision, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./schema";

/**
 * قسم «الأدوات» (tools-spec/) — المرحلة 1: الإعدادات، مؤشر الأسعار، سعر الصرف، النتائج المحفوظة، ومنح «مدفوع» يدوياً.
 *
 * - tool_config_versions: إصدارات كاملة من إعدادات الأدوات (أصلها config/tools/iraq-defaults.json = الإصدار 0).
 *   إضافة فقط: مشغّل يمنع التعديل والحذف، فكل نتيجة تشير إلى إصدار ثابت.
 * - price_reports: تقارير أسعار المواد (المادة، المحافظة، السعر، التاريخ، المصدر). لا تُحذف؛ الاستبعاد بحالة «مرفوض» مع السبب.
 * - fx_rates: سعر صرف الدولار بالدينار، يومي. إضافة فقط.
 * - tool_results: نتيجة محفوظة لأداة مع نسخة الإعدادات والأسعار التي حُسبت بها (لا يتغير تقرير قديم). لا تُعدَّل.
 * - tool_paid_grants: منح صلاحية «مدفوع» يدوياً من الإدارة (تجربة الأدوات قبل ربط الدفع)، بتاريخ انتهاء اختياري.
 *   لا تُحذف؛ الإلغاء يُسجَّل مرة واحدة (من ألغى ومتى ولماذا).
 */

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const toolConfigVersions = pgTable(
  "tool_config_versions",
  {
    version: integer("version").primaryKey(),
    data: jsonb("data").$type<Record<string, unknown>>().notNull(),
    note: text("note").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt,
  },
  (t) => [check("tool_config_versions_version_check", sql`${t.version} >= 1`)],
);

export const priceReports = pgTable(
  "price_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** مفتاح المادة من prices في الإعدادات (rebar_ton، cement_ton...) */
    material: text("material").notNull(),
    governorate: text("governorate").notNull(),
    amount: doublePrecision("amount").notNull(),
    currency: text("currency").notNull().default("IQD"),
    reportedOn: date("reported_on", { mode: "string" }).notNull(),
    /** supplier = مورد موثّق، platform = فريق المنصة، user = مستخدم */
    source: text("source").notNull(),
    sourceName: text("source_name"),
    /** صورة الفاتورة في التخزين الخاص (اختيارية) */
    invoiceKey: text("invoice_key"),
    status: text("status").notNull().default("active"),
    rejectReason: text("reject_reason"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt,
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (t) => [
    index("price_reports_lookup_idx").on(t.material, t.governorate, t.reportedOn),
    check("price_reports_amount_check", sql`${t.amount} > 0`),
    check("price_reports_currency_check", sql`${t.currency} IN ('IQD', 'USD')`),
    check("price_reports_source_check", sql`${t.source} IN ('supplier', 'platform', 'user')`),
    check("price_reports_status_check", sql`${t.status} IN ('active', 'rejected')`),
  ],
);

export const fxRates = pgTable(
  "fx_rates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** دينار لكل دولار */
    rate: doublePrecision("rate").notNull(),
    effectiveOn: date("effective_on", { mode: "string" }).notNull(),
    source: text("source").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt,
  },
  (t) => [index("fx_rates_effective_idx").on(t.effectiveOn), check("fx_rates_rate_check", sql`${t.rate} > 0`)],
);

export const toolResults = pgTable(
  "tool_results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tool: text("tool").notNull(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id),
    title: text("title"),
    input: jsonb("input").$type<Record<string, unknown>>().notNull(),
    result: jsonb("result").$type<Record<string, unknown>>().notNull(),
    configVersion: integer("config_version").notNull(),
    configSnapshot: jsonb("config_snapshot").$type<Record<string, unknown>>().notNull(),
    /** الأسعار المستعملة بتواريخها وحالاتها (للأدوات التي تحسب كلفة) */
    prices: jsonb("prices").$type<Record<string, unknown>>(),
    accuracy: text("accuracy").notNull(),
    engineVersion: text("engine_version").notNull(),
    createdAt,
  },
  (t) => [index("tool_results_owner_idx").on(t.ownerId, t.createdAt), check("tool_results_accuracy_check", sql`${t.accuracy} IN ('A', 'B', 'C')`)],
);

export const toolPaidGrants = pgTable(
  "tool_paid_grants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    grantedBy: uuid("granted_by")
      .notNull()
      .references(() => users.id),
    note: text("note").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt,
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by").references(() => users.id),
    revokeNote: text("revoke_note"),
  },
  (t) => [index("tool_paid_grants_user_idx").on(t.userId)],
);
