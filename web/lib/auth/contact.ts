import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { createSession, type CurrentUser } from "@/lib/auth/session";
import { mergeGuestInto } from "@/lib/auth/guest";
import { adminPhoneList, otpRequired } from "@/lib/auth/mode";
import { toE164Iraq } from "@/lib/auth/phone";
import { ActionError } from "@/lib/requests/core";
import { audit } from "@/lib/audit";

export type ContactInput = { name?: string; phone?: string };

/**
 * يثبّت اسم المستخدم ورقمه في آخر خطوة (إرسال طلب أو إصدار عقد).
 * - حساب ضيف + رقم جديد: يُسجَّل الرقم على الحساب نفسه.
 * - حساب ضيف + رقم مسجّل لعميل: تُنقل مسوداته لحسابه ويُفتح حسابه.
 * الأخطاء تُعاد بمفاتيح contact.name و contact.phone.
 */
export async function applyContact(
  user: CurrentUser,
  contact: ContactInput,
  governorate: string | null,
): Promise<{ user: CurrentUser } | { errors: Record<string, string> }> {
  const errors: Record<string, string> = {};
  const name = (contact.name ?? "").trim() || user.fullName || "";
  if (name.length < 3 || name.length > 120) errors["contact.name"] = "أدخل الاسم الكامل (3 أحرف على الأقل)";

  let phone = user.phone;
  if (!phone) {
    if (otpRequired()) throw new ActionError("سجّل الدخول برقم هاتفك للمتابعة.");
    phone = toE164Iraq(contact.phone ?? "");
    if (!phone) errors["contact.phone"] = "أدخل رقم موبايل عراقي صحيح، مثل 07801234567";
  }
  if (Object.keys(errors).length || !phone) return { errors };

  const db = await getDb();
  let target = user;
  if (!user.phone) {
    if (adminPhoneList().includes(phone)) return { errors: { "contact.phone": "هذا الرقم مخصص لفريق المنصة. استخدم رقماً آخر." } };
    const [existing] = await db.select().from(schema.users).where(eq(schema.users.phone, phone)).limit(1);
    if (existing) {
      if (existing.role !== "client") return { errors: { "contact.phone": "هذا الرقم مخصص لفريق المنصة. استخدم رقماً آخر." } };
      if (!existing.isActive) return { errors: { "contact.phone": "الحساب المرتبط بهذا الرقم موقوف. تواصل مع إدارة المنصة." } };
      // حساب محمي بكلمة مرور: لا يُفتح بالرقم وحده — يسجّل الدخول وتنتقل مسودته تلقائياً
      if (existing.passwordHash) return { errors: { "contact.phone": "هذا الرقم مسجّل بحساب محمي بكلمة مرور. سجّل الدخول أولاً وستبقى مسودتك محفوظة." } };
      await mergeGuestInto(user.id, existing.id);
      await createSession(existing.id);
      target = { id: existing.id, phone: existing.phone, fullName: existing.fullName, email: existing.email, governorate: existing.governorate, role: existing.role };
    } else {
      await db.update(schema.users).set({ phone }).where(eq(schema.users.id, user.id));
      await audit(user.id, "user.phone_added", "user", user.id);
      target = { ...user, phone };
    }
  }
  const patch: Partial<typeof schema.users.$inferInsert> = { lastLoginAt: new Date() };
  if (target.fullName !== name) patch.fullName = name;
  if (!target.governorate && governorate) patch.governorate = governorate;
  await db.update(schema.users).set(patch).where(eq(schema.users.id, target.id));
  return { user: { ...target, fullName: name, governorate: target.governorate ?? governorate } };
}
