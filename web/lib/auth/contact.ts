import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/session";

export type ContactInput = { name?: string; phone?: string };

/**
 * يثبّت اسم المستخدم ورقمه في آخر خطوة (إرسال طلب أو إصدار عقد).
 * - حساب ضيف: يُرفض (لا ربط لرقم غير موثّق ولا فتح لحساب موجود بالرقم وحده) — يُطلب إنشاء حساب أو الدخول.
 * - حساب مسجّل: يُحدَّث الاسم والمحافظة فقط.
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

  if (!user.phone) {
    // أمني: لا يُربط رقم هاتف بحساب، ولا يُفتح حساب موجود، بمجرد كتابة الرقم (كان ذلك يسمح بفتح حساب عميل قديم بمعرفة رقمه).
    // الضيف يُنشئ حساباً برمز تحقق يصل إلى رقمه أو يسجّل الدخول، وتنتقل مسودته تلقائياً.
    errors["contact.phone"] = "لإكمال هذه الخطوة أنشئ حساباً (برمز تحقق يصل إلى رقمك) أو سجّل الدخول من «الدخول» أعلى الصفحة. مسودتك محفوظة وتنتقل إلى حسابك تلقائياً.";
  }
  if (Object.keys(errors).length) return { errors };

  const db = await getDb();
  const target = user;
  const patch: Partial<typeof schema.users.$inferInsert> = { lastLoginAt: new Date() };
  if (target.fullName !== name) patch.fullName = name;
  if (!target.governorate && governorate) patch.governorate = governorate;
  await db.update(schema.users).set(patch).where(eq(schema.users.id, target.id));
  return { user: { ...target, fullName: name, governorate: target.governorate ?? governorate } };
}
