import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { marketRequests } from "./market-request-schema";
import { agreements } from "./agreement-schema";

/**
 * النموذج المالي — تجهيز تقني فقط. لا توجد بوابة دفع مربوطة ولا يُنشئ الكود أي عملية مالية حالياً.
 *
 * - payment_schedule_items: جدول دفعات «تقديري» لكل نسخة اتفاق سارية (قيمة / عمولة / صافي). لا يمثّل مبلغاً مستحقاً.
 * - payment_transactions: عمليات مزوّد الدفع (تحصيل / استرداد / تحويل / تسوية). «مؤكدة» لا تأتي إلا من المزوّد.
 * - ledger_entries: دفتر قيود يُضاف إليه فقط. مشغّلات قاعدة البيانات تمنع تعديله أو حذفه،
 *   وترفض أي قيد غير مرتبط بعملية مؤكدة — فلا يُعتبر أي مبلغ محصّلاً أو مستحقاً دون تأكيد المزوّد.
 * لا يفترض النموذج أن البوابة تدعم تقسيم الأموال أو احتجازها؛ التقسيم محاسبي داخل الدفتر فقط.
 */

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const paymentScheduleItems = pgTable(
  "payment_schedule_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agreementId: uuid("agreement_id")
      .notNull()
      .references(() => agreements.id),
    requestId: uuid("request_id")
      .notNull()
      .references(() => marketRequests.id),
    /** نسخة الاتفاق التي أنتجت الجدول */
    version: integer("version").notNull(),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    percent: integer("percent").notNull(),
    /** قيمة المرحلة (دينار) */
    gross: bigint("gross", { mode: "number" }).notNull(),
    commissionBp: integer("commission_bp").notNull(),
    commission: bigint("commission", { mode: "number" }).notNull(),
    providerNet: bigint("provider_net", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("IQD"),
    createdAt,
  },
  (t) => [uniqueIndex("payment_schedule_uq").on(t.agreementId, t.version, t.position), check("payment_schedule_split_ck", sql`${t.gross} = ${t.commission} + ${t.providerNet} and ${t.commission} >= 0 and ${t.providerNet} >= 0`)],
);

export const paymentTxKind = pgEnum("payment_tx_kind", ["charge", "refund", "payout", "settlement"]);
export const paymentTxStatus = pgEnum("payment_tx_status", ["initiated", "confirmed", "failed"]);

export const paymentTransactions = pgTable(
  "payment_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: paymentTxKind("kind").notNull(),
    status: paymentTxStatus("status").notNull().default("initiated"),
    /** اسم المزوّد (لا يوجد مزوّد مربوط حالياً) */
    gateway: text("gateway").notNull(),
    /** مرجع العملية لدى المزوّد */
    gatewayRef: text("gateway_ref").notNull(),
    /** عملية بيئة اختبار (لا أموال حقيقية) */
    sandbox: boolean("sandbox").notNull().default(true),
    requestId: uuid("request_id").references(() => marketRequests.id),
    agreementId: uuid("agreement_id").references(() => agreements.id),
    scheduleItemId: uuid("schedule_item_id").references(() => paymentScheduleItems.id),
    amount: bigint("amount", { mode: "number" }).notNull(),
    gatewayFee: bigint("gateway_fee", { mode: "number" }).notNull().default(0),
    currency: text("currency").notNull().default("IQD"),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    /** بصمة رسالة التأكيد الواردة من المزوّد */
    payloadSha256: text("payload_sha256"),
    createdAt,
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("payment_tx_gateway_ref_uq").on(t.gateway, t.gatewayRef), index("payment_tx_request_idx").on(t.requestId), check("payment_tx_amount_ck", sql`${t.amount} > 0 and ${t.gatewayFee} >= 0`)],
);

export const ledgerAccount = pgEnum("ledger_account", ["client_funds_held", "platform_commission", "provider_payable", "provider_paid", "gateway_fees", "refunds"]);

export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** لا قيد بلا عملية مؤكدة من المزوّد (يُفرض بمشغّل في قاعدة البيانات) */
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => paymentTransactions.id),
    requestId: uuid("request_id").references(() => marketRequests.id),
    agreementId: uuid("agreement_id").references(() => agreements.id),
    account: ledgerAccount("account").notNull(),
    debit: bigint("debit", { mode: "number" }).notNull().default(0),
    credit: bigint("credit", { mode: "number" }).notNull().default(0),
    currency: text("currency").notNull().default("IQD"),
    /** التصحيح بقيد عكسي يشير إلى القيد الأصلي */
    reversalOf: uuid("reversal_of"),
    note: text("note"),
    createdAt,
  },
  (t) => [index("ledger_tx_idx").on(t.transactionId), index("ledger_request_idx").on(t.requestId), check("ledger_side_ck", sql`${t.debit} >= 0 and ${t.credit} >= 0 and (${t.debit} = 0) <> (${t.credit} = 0)`)],
);
