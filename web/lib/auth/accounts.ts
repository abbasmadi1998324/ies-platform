import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { and, count, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { User } from "@/lib/db/schema";
import { adminPhoneList } from "@/lib/auth/mode";
import { burnPasswordCheck, hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { audit } from "@/lib/audit";

/**
 * منطق الحسابات المشترك بين الويب (Server Actions) وواجهة API للتطبيق.
 * لا يتعامل مع ملفات تعريف الارتباط ولا التوجيه.
 */

export type AccountType = NonNullable<User["accountType"]>;
export const ACCOUNT_TYPES: Record<AccountType, string> = { customer: "عميل (صاحب مشروع)", engineer: "مهندس مستقل", company: "مكتب أو شركة" };

const FAIL_LIMIT_PHONE = 5; // خلال 15 دقيقة
const FAIL_LIMIT_IP = 30; // خلال ساعة
const REGISTER_LIMIT_IP = 10; // حسابات جديدة لكل IP خلال ساعة

export async function countAttempts(field: "phone" | "ip", value: string, kind: string, minutes: number) {
  if (process.env.NODE_ENV !== "production" && process.env.DEV_DISABLE_RATE_LIMIT === "true") return 0;
  const db = await getDb();
  const col = field === "phone" ? schema.authAttempts.phone : schema.authAttempts.ip;
  const [row] = await db
    .select({ n: count() })
    .from(schema.authAttempts)
    .where(and(eq(col, value), eq(schema.authAttempts.kind, kind), gt(schema.authAttempts.createdAt, new Date(Date.now() - minutes * 60_000))));
  return row?.n ?? 0;
}

export async function recordAttempt(phone: string, kind: string, ip: string | null) {
  const db = await getDb();
  await db.insert(schema.authAttempts).values({ phone, kind, ip });
}

export async function findUserByPhone(phone: string) {
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(eq(schema.users.phone, phone)).limit(1);
  return u ?? null;
}

/** كلمة مرور الفريق المشتركة (النموذج السابق) — تبقى لحسابات الفريق التي لم تعيّن كلمة مرور فردية بعد */
export function checkStaffPassword(given: string): { ok: true } | { ok: false; error: string } {
  const expected = process.env.STAFF_PASSWORD ?? "";
  if (process.env.NODE_ENV === "production" && expected.length < 12) return { ok: false, error: "دخول الفريق غير مفعّل: STAFF_PASSWORD غير مضبوطة." };
  if (!expected) return { ok: true }; // التطوير فقط
  const digest = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(digest(given), digest(expected)) ? { ok: true } : { ok: false, error: "رقم الهاتف أو كلمة المرور غير صحيحة." };
}

export type AuthResult =
  | { ok: true; user: User }
  /** حساب من النسخة السابقة بلا كلمة مرور — يحتاج تعيينها */
  | { ok: false; setup: true; error?: string }
  | { ok: false; error: string; setup?: false };

const BAD = "رقم الهاتف أو كلمة المرور غير صحيحة.";

/** التحقق من رقم الهاتف وكلمة المرور مع تحديد المحاولات */
export async function authenticate(phone: string, password: string, ip: string | null): Promise<AuthResult> {
  if ((await countAttempts("phone", phone, "pw_fail", 15)) >= FAIL_LIMIT_PHONE) return { ok: false, error: "محاولات خاطئة كثيرة على هذا الرقم. حاول بعد 15 دقيقة." };
  if (ip && (await countAttempts("ip", ip, "pw_fail", 60)) >= FAIL_LIMIT_IP) return { ok: false, error: "محاولات كثيرة من هذا الجهاز. حاول لاحقاً." };

  const db = await getDb();
  let user = await findUserByPhone(phone);
  const bootstrapAdmin = adminPhoneList().includes(phone);

  if (!user) {
    if (bootstrapAdmin && password) {
      // المدير الأولي (ADMIN_PHONES) يدخل أول مرة بكلمة مرور الفريق
      const staff = checkStaffPassword(password);
      if (!staff.ok) {
        await recordAttempt(phone, "pw_fail", ip);
        return { ok: false, error: staff.error };
      }
      [user] = await db.insert(schema.users).values({ phone, role: "admin" }).returning();
      await audit(user.id, "user.registered", "user", user.id, { via: "bootstrap_admin" });
      return { ok: true, user };
    }
    await burnPasswordCheck(password);
    await recordAttempt(phone, "pw_fail", ip);
    return { ok: false, error: "لا يوجد حساب بهذا الرقم. أنشئ حساباً جديداً." };
  }

  if (!user.isActive) return { ok: false, error: "هذا الحساب موقوف. تواصل مع إدارة المنصة." };

  if (user.passwordHash) {
    if (!(await verifyPassword(password, user.passwordHash))) {
      await recordAttempt(phone, "pw_fail", ip);
      return { ok: false, error: BAD };
    }
  } else if (user.role !== "client" || bootstrapAdmin) {
    // حساب فريق قديم بلا كلمة مرور فردية: كلمة مرور الفريق
    const staff = checkStaffPassword(password);
    if (!staff.ok) {
      await recordAttempt(phone, "pw_fail", ip);
      return { ok: false, error: staff.error };
    }
  } else {
    // عميل من النسخة السابقة (الدخول كان بالرقم فقط)
    return { ok: false, setup: true };
  }

  if (bootstrapAdmin && user.role !== "admin") {
    [user] = await db.update(schema.users).set({ role: "admin" }).where(eq(schema.users.id, user.id)).returning();
    await audit(user.id, "user.role_bootstrap_admin", "user", user.id);
  }
  await recordAttempt(phone, "pw_ok", ip);
  await db.update(schema.users).set({ lastLoginAt: new Date() }).where(eq(schema.users.id, user.id));
  return { ok: true, user };
}

/**
 * تعيين كلمة مرور لحساب عميل من النسخة السابقة (كان الدخول بالرقم فقط).
 * لا تُستدعى إلا بعد إثبات ملكية الرقم برمز OTP (الغرض legacy_claim) — معرفة الرقم وحدها لا تكفي.
 * بدون مزوّد رسائل: الاستعادة عبر الإدارة (إعادة تعيين بكلمة مؤقتة بعد التأكد من الهوية).
 */
export async function setupLegacyPassword(phone: string, password: string, ip: string | null, proof: { otpVerified: true }): Promise<{ ok: true; user: User } | { ok: false; error: string }> {
  if (proof?.otpVerified !== true) return { ok: false, error: "يلزم التحقق من الرقم أولاً." };
  const user = await findUserByPhone(phone);
  if (!user || user.passwordHash || user.role !== "client" || adminPhoneList().includes(phone)) return { ok: false, error: "لا يمكن تعيين كلمة مرور لهذا الحساب بهذه الطريقة." };
  if (!user.isActive) return { ok: false, error: "هذا الحساب موقوف. تواصل مع إدارة المنصة." };
  const problem = passwordProblem(password, phone);
  if (problem) return { ok: false, error: problem };
  const db = await getDb();
  const [u] = await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(password), passwordChangedAt: new Date(), lastLoginAt: new Date(), phoneVerifiedAt: new Date(), accountType: user.accountType ?? "customer" })
    .where(eq(schema.users.id, user.id))
    .returning();
  await recordAttempt(phone, "pw_setup", ip);
  await audit(user.id, "user.password_set_legacy", "user", user.id);
  return { ok: true, user: u };
}

export type RegisterInput = { phone: string; fullName: string; password: string; accountType: AccountType; governorate: string; acceptTerms: boolean };

/** فحص بيانات التسجيل قبل إرسال رمز التحقق (حتى لا تُستهلك رسائل على بيانات مرفوضة) */
export async function registrationProblems(input: Omit<RegisterInput, "password"> & { password?: string }): Promise<Record<string, string>> {
  const errors: Record<string, string> = {};
  const fullName = input.fullName.trim();
  if (fullName.length < 3 || fullName.length > 120) errors.fullName = "أدخل الاسم الكامل (3 أحرف على الأقل).";
  if (input.password !== undefined) {
    const problem = passwordProblem(input.password, input.phone);
    if (problem) errors.password = problem;
  }
  if (!ACCOUNT_TYPES[input.accountType]) errors.accountType = "اختر نوع الحساب.";
  if (!input.acceptTerms) errors.acceptTerms = "يجب الموافقة على الشروط وسياسة الخصوصية.";
  if (adminPhoneList().includes(input.phone)) errors.phone = "هذا الرقم مخصص لإدارة المنصة.";
  const existing = await findUserByPhone(input.phone);
  if (existing && (existing.passwordHash || existing.role !== "client")) errors.phone = "هذا الرقم مسجّل مسبقاً. سجّل الدخول بدلاً من ذلك.";
  else if (existing && !existing.isActive) errors.phone = "الحساب المرتبط بهذا الرقم موقوف. تواصل مع إدارة المنصة.";
  return errors;
}

/** إنشاء الحساب — لا يُستدعى إلا بعد إثبات ملكية الرقم برمز OTP (الغرض register) */
export async function registerUser(input: RegisterInput, ip: string | null, guestId: string | null, proof: { otpVerified: true }): Promise<{ ok: true; user: User } | { ok: false; errors: Record<string, string> }> {
  if (proof?.otpVerified !== true) return { ok: false, errors: { form: "يلزم التحقق من رقم الهاتف." } };
  const errors: Record<string, string> = {};
  const fullName = input.fullName.trim();
  if (fullName.length < 3 || fullName.length > 120) errors.fullName = "أدخل الاسم الكامل (3 أحرف على الأقل).";
  const problem = passwordProblem(input.password, input.phone);
  if (problem) errors.password = problem;
  if (!ACCOUNT_TYPES[input.accountType]) errors.accountType = "اختر نوع الحساب.";
  if (!input.acceptTerms) errors.acceptTerms = "يجب الموافقة على الشروط وسياسة الخصوصية.";
  if (adminPhoneList().includes(input.phone)) errors.phone = "هذا الرقم مخصص لإدارة المنصة.";
  if (Object.keys(errors).length) return { ok: false, errors };

  if (ip && (await countAttempts("ip", ip, "register", 60)) >= REGISTER_LIMIT_IP) return { ok: false, errors: { form: "عدد كبير من الحسابات الجديدة من هذا الجهاز. حاول لاحقاً." } };

  const db = await getDb();
  const existing = await findUserByPhone(input.phone);
  if (existing) {
    if (existing.passwordHash || existing.role !== "client") return { ok: false, errors: { phone: "هذا الرقم مسجّل مسبقاً. سجّل الدخول بدلاً من ذلك." } };
    // حساب عميل من النسخة السابقة: يُستكمل بدل إنشاء حساب مكرر (تبقى طلباته السابقة)
    if (!existing.isActive) return { ok: false, errors: { phone: "الحساب المرتبط بهذا الرقم موقوف. تواصل مع إدارة المنصة." } };
  }
  const values = {
    fullName,
    passwordHash: await hashPassword(input.password),
    passwordChangedAt: new Date(),
    accountType: input.accountType,
    governorate: input.governorate,
    termsAcceptedAt: new Date(),
    lastLoginAt: new Date(),
    phoneVerifiedAt: new Date(),
  };
  let user: User;
  if (existing) {
    [user] = await db.update(schema.users).set(values).where(eq(schema.users.id, existing.id)).returning();
    await audit(user.id, "user.registered_legacy_upgrade", "user", user.id, { accountType: input.accountType });
  } else if (guestId) {
    // حساب الضيف الحالي (مسودات بلا رقم) يصبح الحساب الحقيقي
    [user] = await db.update(schema.users).set({ ...values, phone: input.phone }).where(eq(schema.users.id, guestId)).returning();
    await audit(user.id, "user.registered", "user", user.id, { accountType: input.accountType, fromGuest: true });
  } else {
    [user] = await db.insert(schema.users).values({ ...values, phone: input.phone, role: "client" }).returning();
    await audit(user.id, "user.registered", "user", user.id, { accountType: input.accountType });
  }
  await recordAttempt(input.phone, "register", ip);
  return { ok: true, user };
}

export async function changePassword(userId: string, current: string | null, next: string): Promise<{ ok: true } | { ok: false; errors: Record<string, string> }> {
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (!u) return { ok: false, errors: { form: "الحساب غير موجود." } };
  // إن كانت للحساب كلمة مرور ولم يُفرض تغييرها، يجب إدخال الحالية
  if (u.passwordHash && !u.mustChangePassword && !(await verifyPassword(current ?? "", u.passwordHash))) return { ok: false, errors: { current: "كلمة المرور الحالية غير صحيحة." } };
  if (u.passwordHash && u.mustChangePassword && current !== null && !(await verifyPassword(current, u.passwordHash))) return { ok: false, errors: { current: "كلمة المرور المؤقتة غير صحيحة." } };
  const problem = passwordProblem(next, u.phone);
  if (problem) return { ok: false, errors: { password: problem } };
  if (u.passwordHash && (await verifyPassword(next, u.passwordHash))) return { ok: false, errors: { password: "اختر كلمة مرور مختلفة عن الحالية." } };
  await db.update(schema.users).set({ passwordHash: await hashPassword(next), passwordChangedAt: new Date(), mustChangePassword: false }).where(eq(schema.users.id, userId));
  await audit(userId, "user.password_changed", "user", userId);
  return { ok: true };
}

/** إعادة تعيين كلمة المرور بعد التحقق برمز OTP */
export async function resetPasswordByOtp(phone: string, next: string): Promise<{ ok: true; user: User } | { ok: false; error: string }> {
  const user = await findUserByPhone(phone);
  if (!user || !user.isActive) return { ok: false, error: "لا يوجد حساب فعال بهذا الرقم." };
  const problem = passwordProblem(next, phone);
  if (problem) return { ok: false, error: problem };
  const db = await getDb();
  const [u] = await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(next), passwordChangedAt: new Date(), mustChangePassword: false, phoneVerifiedAt: new Date() })
    .where(eq(schema.users.id, user.id))
    .returning();
  // إنهاء كل الجلسات السابقة
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
  await audit(user.id, "user.password_reset_otp", "user", user.id);
  return { ok: true, user: u };
}
