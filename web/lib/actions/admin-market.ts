"use server";

import { refresh } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { hashPassword, temporaryPassword } from "@/lib/auth/password";
import { ActionError } from "@/lib/requests/core";
import { audit } from "@/lib/audit";
import { run } from "./result";
import { setProviderStatus, type ProviderStatus } from "@/lib/market/provider-account";

/** إجراءات الإدارة الخاصة بالسوق — كل إجراء يتطلب دور المدير ويُسجَّل */

const ADMIN_STATUSES: ProviderStatus[] = ["active", "verified", "rejected", "suspended", "banned", "pending_verification", "incomplete"];

export async function adminSetProviderStatus(input: { ownerType: "engineer" | "company"; ownerId: string; status: ProviderStatus; note?: string }) {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    if (!ADMIN_STATUSES.includes(input.status)) throw new ActionError("حالة غير معروفة.");
    const note = input.note?.trim().slice(0, 1000) || null;
    if (["rejected", "suspended", "banned"].includes(input.status) && !note) throw new ActionError("اكتب سبب القرار؛ يظهر لصاحب الملف.");
    await setProviderStatus(input.ownerType, input.ownerId, input.status, admin.id, note);
    refresh();
    return {};
  });
}

export async function adminReviewDocument(input: { id: string; status: "accepted" | "rejected" | "pending"; note?: string }) {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    const db = await getDb();
    const note = input.note?.trim().slice(0, 500) || null;
    if (input.status === "rejected" && !note) throw new ActionError("اكتب سبب رفض الوثيقة.");
    const [d] = await db
      .update(schema.verificationDocuments)
      .set({ status: input.status, note, reviewedBy: admin.id, reviewedAt: new Date() })
      .where(eq(schema.verificationDocuments.id, input.id))
      .returning({ id: schema.verificationDocuments.id });
    if (!d) throw new ActionError("الوثيقة غير موجودة.");
    await audit(admin.id, "provider.document_reviewed", "verification_document", input.id, { status: input.status, note });
    refresh();
    return {};
  });
}

/** إعادة تعيين كلمة مرور مستخدم: كلمة مؤقتة تُعرض للمدير مرة واحدة ويُلزم المستخدم بتغييرها */
export async function adminResetPassword(userId: string) {
  return run<{ temp: string }>(async () => {
    const admin = await requireUser(["admin"]);
    if (admin.id === userId) throw new ActionError("غيّر كلمة مرورك من صفحة حسابك.");
    const db = await getDb();
    const temp = temporaryPassword();
    const [u] = await db
      .update(schema.users)
      .set({ passwordHash: await hashPassword(temp), mustChangePassword: true, passwordChangedAt: new Date() })
      .where(eq(schema.users.id, userId))
      .returning({ id: schema.users.id });
    if (!u) throw new ActionError("المستخدم غير موجود.");
    await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
    await audit(admin.id, "user.password_reset_by_admin", "user", userId);
    return { temp };
  });
}

/** نسبة العمولة (نقاط أساس: 1000 = 10%). تُطبق على الاتفاقات الجديدة فقط عند تفعيلها في مرحلة الدفع */
export async function adminSetCommission(input: { percent: number }) {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    const bp = Math.round(input.percent * 100);
    if (!Number.isFinite(bp) || bp < 0 || bp > 5000) throw new ActionError("نسبة بين 0% و50%.");
    const db = await getDb();
    const [old] = await db.select().from(schema.platformSettings).where(eq(schema.platformSettings.key, "commission_rate_bp"));
    await db
      .insert(schema.platformSettings)
      .values({ key: "commission_rate_bp", value: bp, updatedBy: admin.id })
      .onConflictDoUpdate({ target: schema.platformSettings.key, set: { value: bp, updatedBy: admin.id, updatedAt: new Date() } });
    await audit(admin.id, "settings.commission_changed", "platform_settings", "commission_rate_bp", { from: old?.value ?? null, to: bp });
    refresh();
    return {};
  });
}

/**
 * توثيق ملكية الرقم يدوياً (مسار الاسترداد الإداري للحسابات القديمة):
 * بعد تحقق المدير من الهوية خارج المنصة (اتصال بالرقم نفسه + مطابقة الاسم/الوثيقة). السبب إلزامي ويُسجَّل.
 */
export async function adminConfirmPhone(input: { userId: string; note: string }) {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    if (admin.id === input.userId) throw new ActionError("وثّق رقمك من صفحة حسابك.");
    const note = input.note?.trim().slice(0, 500);
    if (!note || note.length < 10) throw new ActionError("اكتب كيف تحققت من ملكية الرقم والهوية (10 أحرف على الأقل).");
    const db = await getDb();
    const [u] = await db
      .update(schema.users)
      .set({ phoneVerifiedAt: new Date() })
      .where(eq(schema.users.id, input.userId))
      .returning({ id: schema.users.id });
    if (!u) throw new ActionError("المستخدم غير موجود.");
    await audit(admin.id, "user.phone_verified_by_admin", "user", input.userId, { note });
    refresh();
    return {};
  });
}
