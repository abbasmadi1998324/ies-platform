"use server";

import { refresh } from "next/cache";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { toE164Iraq } from "@/lib/auth/phone";
import { ActionError } from "@/lib/requests/core";
import { audit } from "@/lib/audit";
import { run } from "./result";
import { GOVERNORATES, PRICE_KEYS, type Governorate, type PriceKey } from "@/config/tools";
import { applyConfigChanges } from "@/lib/tools/shared/config-edit";
import { mergeTiers } from "@/lib/tools/shared/access";
import { isoDay } from "@/lib/tools/shared/units";
import { isMissingTable, loadToolConfig, SETTING_PRICES_PUBLIC, SETTING_TIERS } from "@/lib/tools/server";

/**
 * إجراءات إدارة قسم الأدوات — المرحلة 1: كلها للمدير فقط، وكل إجراء يُسجَّل في سجل العمليات.
 * إدخال الأسعار للمدير فقط في هذه المرحلة (قرار المالك).
 */

const NOTE_MAX = 500;
const cleanNote = (s: unknown) => String(s ?? "").trim().slice(0, NOTE_MAX);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** رسالة واضحة إذا لم يُطبَّق ترحيل الجداول بعد */
async function guarded<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (isMissingTable(e)) throw new ActionError("جداول الأدوات غير موجودة بعد في قاعدة البيانات (ترحيل 0015 لم يُطبَّق).");
    throw e;
  }
}

function validDate(s: unknown, label: string) {
  const v = String(s ?? "");
  if (!DATE_RE.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`))) throw new ActionError(`${label}: تاريخ غير صالح.`);
  if (v > isoDay(new Date())) throw new ActionError(`${label}: لا يمكن أن يكون في المستقبل.`);
  return v;
}

/* ───────── الإعدادات ───────── */

export async function saveToolConfig(input: { baseVersion: number; changes: Record<string, unknown>; note: string; confirmLarge?: boolean }) {
  return run<{ version: number; large: string[] }>(async () => {
    const admin = await requireUser(["admin"]);
    const note = cleanNote(input.note);
    if (note.length < 5) throw new ActionError("اكتب سبب التعديل ومصدره (5 أحرف على الأقل).");
    const current = await loadToolConfig();
    if (!current.tablesReady) throw new ActionError("جداول الأدوات غير موجودة بعد في قاعدة البيانات (ترحيل 0015 لم يُطبَّق).");
    if (input.baseVersion !== current.version) throw new ActionError("عُدّلت الإعدادات من جلسة أخرى. حدّث الصفحة وأعد التعديل.");
    let applied;
    try {
      applied = applyConfigChanges(current.data as unknown as Record<string, unknown>, input.changes ?? {});
    } catch (e) {
      throw new ActionError((e as Error).message);
    }
    if (!applied.diffs.length) throw new ActionError("لا يوجد تغيير للحفظ.");
    const large = applied.diffs.filter((d) => d.large).map((d) => d.path);
    if (large.length && !input.confirmLarge) return { version: current.version, large };
    const version = current.version + 1;
    const db = await getDb();
    await guarded(() => db.insert(schema.toolConfigVersions).values({ version, data: applied.data, note, createdBy: admin.id }));
    await audit(admin.id, "tools.config_saved", "tool_config_versions", String(version), { from: current.version, note, diffs: applied.diffs });
    refresh();
    return { version, large: [] };
  });
}

/* ───────── الباقات والظهور ───────── */

async function upsertSetting(adminId: string, key: string, value: unknown, action: string) {
  const db = await getDb();
  const [old] = await db.select().from(schema.platformSettings).where(eq(schema.platformSettings.key, key));
  await db
    .insert(schema.platformSettings)
    .values({ key, value, updatedBy: adminId })
    .onConflictDoUpdate({ target: schema.platformSettings.key, set: { value, updatedBy: adminId, updatedAt: new Date() } });
  await audit(adminId, action, "platform_settings", key, { from: old?.value ?? null, to: value });
}

export async function setToolTiers(input: { tiers: Record<string, string> }) {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    await upsertSetting(admin.id, SETTING_TIERS, mergeTiers(input.tiers), "tools.tiers_changed");
    refresh();
    return {};
  });
}

export async function setPricesPublic(input: { open: boolean }) {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    await upsertSetting(admin.id, SETTING_PRICES_PUBLIC, input.open === true, "tools.prices_public_changed");
    refresh();
    return {};
  });
}

/* ───────── مؤشر الأسعار ───────── */

export async function addPriceReport(input: {
  material: string;
  governorate: string;
  amount: number;
  currency: string;
  reportedOn: string;
  source: string;
  sourceName?: string;
}) {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    if (!PRICE_KEYS.includes(input.material as PriceKey)) throw new ActionError("مادة غير معروفة.");
    if (!GOVERNORATES.includes(input.governorate as Governorate)) throw new ActionError("محافظة غير معروفة.");
    if (input.currency !== "IQD" && input.currency !== "USD") throw new ActionError("العملة دينار أو دولار.");
    if (!["supplier", "platform", "user"].includes(input.source)) throw new ActionError("مصدر غير معروف.");
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw new ActionError("السعر رقم أكبر من صفر.");
    const reportedOn = validDate(input.reportedOn, "تاريخ السعر");
    const sourceName = cleanNote(input.sourceName) || null;
    if (input.source === "supplier" && !sourceName) throw new ActionError("اكتب اسم المورد.");
    const db = await getDb();
    const [r] = await guarded(() =>
      db
        .insert(schema.priceReports)
        .values({ material: input.material, governorate: input.governorate, amount, currency: input.currency, reportedOn, source: input.source, sourceName, createdBy: admin.id })
        .returning({ id: schema.priceReports.id }),
    );
    await audit(admin.id, "tools.price_reported", "price_report", r.id, { material: input.material, governorate: input.governorate, amount, currency: input.currency, reportedOn, source: input.source });
    refresh();
    return {};
  });
}

export async function rejectPriceReport(input: { id: string; reason: string }) {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    const reason = cleanNote(input.reason);
    if (reason.length < 5) throw new ActionError("اكتب سبب الاستبعاد (5 أحرف على الأقل).");
    const db = await getDb();
    const [r] = await guarded(() =>
      db
        .update(schema.priceReports)
        .set({ status: "rejected", rejectReason: reason, reviewedBy: admin.id, reviewedAt: new Date() })
        .where(and(eq(schema.priceReports.id, String(input.id)), eq(schema.priceReports.status, "active")))
        .returning({ id: schema.priceReports.id }),
    );
    if (!r) throw new ActionError("التقرير غير موجود أو مستبعد سابقاً.");
    await audit(admin.id, "tools.price_rejected", "price_report", r.id, { reason });
    refresh();
    return {};
  });
}

export async function addFxRate(input: { rate: number; effectiveOn: string; source: string }) {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    const rate = Number(input.rate);
    if (!Number.isFinite(rate) || rate <= 0) throw new ActionError("سعر الصرف رقم أكبر من صفر.");
    const effectiveOn = validDate(input.effectiveOn, "تاريخ السعر");
    const source = cleanNote(input.source);
    if (source.length < 2) throw new ActionError("اكتب مصدر سعر الصرف.");
    const db = await getDb();
    const [r] = await guarded(() => db.insert(schema.fxRates).values({ rate, effectiveOn, source, createdBy: admin.id }).returning({ id: schema.fxRates.id }));
    await audit(admin.id, "tools.fx_added", "fx_rate", r.id, { rate, effectiveOn, source });
    refresh();
    return {};
  });
}

/* ───────── منح «مدفوع» يدوياً ───────── */

export async function grantPaidAccess(input: { phone: string; note: string; expiresOn?: string }) {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    const phone = toE164Iraq(String(input.phone ?? ""));
    if (!phone) throw new ActionError("رقم هاتف عراقي غير صالح.");
    const note = cleanNote(input.note);
    if (note.length < 5) throw new ActionError("اكتب سبب المنح (5 أحرف على الأقل).");
    let expiresAt: Date | null = null;
    if (input.expiresOn) {
      if (!DATE_RE.test(input.expiresOn)) throw new ActionError("تاريخ الانتهاء غير صالح.");
      if (input.expiresOn <= isoDay(new Date())) throw new ActionError("تاريخ الانتهاء يجب أن يكون بعد اليوم.");
      expiresAt = new Date(`${input.expiresOn}T23:59:59Z`);
    }
    const db = await getDb();
    const [u] = await db.select({ id: schema.users.id, role: schema.users.role }).from(schema.users).where(eq(schema.users.phone, phone));
    if (!u) throw new ActionError("لا يوجد حساب بهذا الرقم.");
    if (u.role === "admin") throw new ActionError("حسابات الإدارة لها كل الميزات أصلاً.");
    const [open] = await guarded(() =>
      db
        .select({ id: schema.toolPaidGrants.id, expiresAt: schema.toolPaidGrants.expiresAt })
        .from(schema.toolPaidGrants)
        .where(and(eq(schema.toolPaidGrants.userId, u.id), isNull(schema.toolPaidGrants.revokedAt)))
        .orderBy(desc(schema.toolPaidGrants.createdAt))
        .limit(1),
    );
    if (open && (!open.expiresAt || open.expiresAt > new Date())) throw new ActionError("لهذا الحساب منحة سارية. ألغِها أولاً لتغيير مدتها.");
    const [g] = await db.insert(schema.toolPaidGrants).values({ userId: u.id, grantedBy: admin.id, note, expiresAt }).returning({ id: schema.toolPaidGrants.id });
    await audit(admin.id, "tools.paid_granted", "tool_paid_grant", g.id, { userId: u.id, note, expiresAt: expiresAt?.toISOString() ?? null });
    refresh();
    return {};
  });
}

export async function revokePaidAccess(input: { id: string; note: string }) {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    const note = cleanNote(input.note);
    if (note.length < 5) throw new ActionError("اكتب سبب الإلغاء (5 أحرف على الأقل).");
    const db = await getDb();
    const [g] = await guarded(() =>
      db
        .update(schema.toolPaidGrants)
        .set({ revokedAt: new Date(), revokedBy: admin.id, revokeNote: note })
        .where(and(eq(schema.toolPaidGrants.id, String(input.id)), isNull(schema.toolPaidGrants.revokedAt)))
        .returning({ id: schema.toolPaidGrants.id, userId: schema.toolPaidGrants.userId }),
    );
    if (!g) throw new ActionError("المنحة غير موجودة أو ملغاة سابقاً.");
    await audit(admin.id, "tools.paid_revoked", "tool_paid_grant", g.id, { userId: g.userId, note });
    refresh();
    return {};
  });
}
