"use server";

import { createHash, timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { and, count, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { toE164Iraq } from "@/lib/auth/phone";
import { checkOtp, sendOtp, type OtpChannel } from "@/lib/auth/otp-provider";
import { clientIp, createSession, destroySession, getCurrentUser, homeFor } from "@/lib/auth/session";
import { adminPhoneList, otpRequired } from "@/lib/auth/mode";
import { mergeGuestInto } from "@/lib/auth/guest";
import { audit } from "@/lib/audit";
import { governorates } from "@/lib/data/request-fields";

export type LoginState =
  | { step: "phone"; error?: string; phoneInput?: string }
  | { step: "code"; phone: string; channel: OtpChannel; error?: string; info?: string; devCode?: string }
  | { step: "staff"; phone: string; error?: string };

const SEND_LIMIT_PHONE = 3; // خلال 10 دقائق
const SEND_LIMIT_IP = 15; // خلال ساعة
const VERIFY_FAIL_LIMIT = 8; // خلال 10 دقائق
const DIRECT_LOGIN_LIMIT_IP = 30; // دخول بالرقم فقط: لكل IP خلال ساعة
const STAFF_FAIL_LIMIT = 5; // كلمة مرور الفريق: محاولات خاطئة خلال 10 دقائق

async function countAttempts(field: "phone" | "ip", value: string, kind: string, minutes: number) {
  // للاختبارات المحلية فقط — يُتجاهل تماماً في الإنتاج
  if (process.env.NODE_ENV !== "production" && process.env.DEV_DISABLE_RATE_LIMIT === "true") return 0;
  const db = await getDb();
  const since = new Date(Date.now() - minutes * 60 * 1000);
  const col = field === "phone" ? schema.authAttempts.phone : schema.authAttempts.ip;
  const [row] = await db
    .select({ n: count() })
    .from(schema.authAttempts)
    .where(and(eq(col, value), eq(schema.authAttempts.kind, kind), gt(schema.authAttempts.createdAt, since)));
  return row?.n ?? 0;
}

async function recordAttempt(phone: string, kind: string) {
  const db = await getDb();
  await db.insert(schema.authAttempts).values({ phone, kind, ip: await clientIp() });
}

/** المرحلة 1: إرسال رمز التحقق */
export async function requestCode(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const phoneInput = String(formData.get("phone") ?? "");
  const channel: OtpChannel = formData.get("channel") === "sms" ? "sms" : "whatsapp";
  const phone = toE164Iraq(phoneInput);
  if (!phone) {
    return { step: "phone", phoneInput, error: "أدخل رقم موبايل عراقي صحيح، مثل 07801234567" };
  }

  const ip = await clientIp();

  // الدخول بالرقم فقط أُغلق نهائياً (ثغرة: يفتح جلسة لأي رقم بلا إثبات ملكية).
  // المسار المعتمد: رقم الهاتف + كلمة المرور (lib/actions/account.ts)، والحساب الجديد برمز تحقق.
  if (!otpRequired()) {
    if (ip && (await countAttempts("ip", ip, "direct_login", 60)) >= DIRECT_LOGIN_LIMIT_IP) {
      return { step: "phone", phoneInput, error: "عدد كبير من المحاولات. حاول لاحقاً." };
    }
    await recordAttempt(phone, "direct_login_blocked");
    return { step: "phone", phoneInput, error: "الدخول بالرقم وحده متوقف. ادخل برقم الهاتف وكلمة المرور من صفحة الدخول." };
  }

  if ((await countAttempts("phone", phone, "send", 10)) >= SEND_LIMIT_PHONE) {
    return { step: "phone", phoneInput, error: "طلبت عدة رموز خلال وقت قصير. انتظر 10 دقائق ثم حاول مجدداً." };
  }
  if (ip && (await countAttempts("ip", ip, "send", 60)) >= SEND_LIMIT_IP) {
    return { step: "phone", phoneInput, error: "عدد كبير من المحاولات. حاول لاحقاً." };
  }

  const result = await sendOtp(phone, channel);
  if (!result.ok) {
    return { step: "phone", phoneInput, error: result.error };
  }
  await recordAttempt(phone, "send");

  return {
    step: "code",
    phone,
    channel,
    info: channel === "whatsapp" ? "أرسلنا رمز التحقق إلى واتساب." : "أرسلنا رمز التحقق برسالة SMS.",
    devCode: result.devCode,
  };
}

/** المرحلة 2: التحقق من الرمز وتسجيل الدخول */
export async function verifyCode(prev: LoginState, formData: FormData): Promise<LoginState> {
  if (prev.step !== "code") return { step: "phone" };
  const code = String(formData.get("code") ?? "")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\D/g, "");
  const next = safeNext(String(formData.get("next") ?? ""));

  if (code.length !== 6) return { ...prev, error: "الرمز مكوّن من 6 أرقام.", info: undefined };

  if ((await countAttempts("phone", prev.phone, "verify_fail", 10)) >= VERIFY_FAIL_LIMIT) {
    return { step: "phone", error: "محاولات خاطئة كثيرة. اطلب رمزاً جديداً بعد 10 دقائق." };
  }

  const result = await checkOtp(prev.phone, code);
  if (!result.ok) {
    await recordAttempt(prev.phone, "verify_fail");
    if (result.exhausted) return { step: "phone", error: result.error };
    return { ...prev, error: result.error, info: undefined, devCode: undefined };
  }
  await recordAttempt(prev.phone, "verify_ok");
  // الرمز وصل إلى الرقم: ملكيته مثبتة
  const db = await getDb();
  await db.update(schema.users).set({ phoneVerifiedAt: new Date() }).where(eq(schema.users.phone, prev.phone));
  return finishLogin(prev.phone, next);
}

/** هل الرقم لحساب إدارة أو مهندس (أو مدير أولي من ADMIN_PHONES)؟ */
async function isStaffPhone(phone: string) {
  if (adminPhoneList().includes(phone)) return true;
  const db = await getDb();
  const [u] = await db.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.phone, phone)).limit(1);
  return !!u && u.role !== "client";
}

/** التحقق من كلمة مرور الفريق لحسابات الإدارة والمهندسين */
export async function verifyStaff(prev: LoginState, formData: FormData): Promise<LoginState> {
  if (prev.step !== "staff") return { step: "phone" };
  // الحالة السابقة تأتي من المتصفح ويمكن تزويرها: نتحقق من أن الرقم لحساب فريق فعلاً
  if (!(await isStaffPhone(prev.phone))) return { step: "phone", error: "هذا المسار لحسابات فريق المنصة فقط." };
  // كلمة المرور المشتركة لا تتجاوز كلمة مرور فردية: من عيّن كلمة مروره يدخل بها من صفحة الدخول فقط
  {
    const db = await getDb();
    const [u] = await db.select({ passwordHash: schema.users.passwordHash }).from(schema.users).where(eq(schema.users.phone, prev.phone)).limit(1);
    if (u?.passwordHash) {
      await recordAttempt(prev.phone, "staff_shared_blocked");
      return { step: "phone", error: "لهذا الحساب كلمة مرور خاصة. ادخل بها من صفحة الدخول." };
    }
  }
  const next = safeNext(String(formData.get("next") ?? ""));
  if ((await countAttempts("phone", prev.phone, "staff_fail", 10)) >= STAFF_FAIL_LIMIT) {
    return { ...prev, error: "محاولات خاطئة كثيرة. حاول بعد 10 دقائق." };
  }
  const expected = process.env.STAFF_PASSWORD ?? "";
  const production = process.env.NODE_ENV === "production";
  if (production && expected.length < 12) {
    return { ...prev, error: "دخول الفريق غير مفعّل: STAFF_PASSWORD غير مضبوطة أو أقصر من 12 حرفاً." };
  }
  // في التطوير فقط: بدون STAFF_PASSWORD يُسمح بدخول الفريق مباشرة
  if (expected) {
    const digest = (v: string) => createHash("sha256").update(v).digest();
    const given = String(formData.get("password") ?? "");
    if (!timingSafeEqual(digest(given), digest(expected))) {
      await recordAttempt(prev.phone, "staff_fail");
      return { ...prev, error: "كلمة المرور غير صحيحة." };
    }
  }
  await recordAttempt(prev.phone, "staff_ok");
  return finishLogin(prev.phone, next);
}

/** إنشاء/تحديث المستخدم وفتح الجلسة ثم التوجيه */
async function finishLogin(phone: string, next: string | null): Promise<LoginState> {
  const db = await getDb();
  const isBootstrapAdmin = adminPhoneList().includes(phone);

  let [user] = await db.select().from(schema.users).where(eq(schema.users.phone, phone)).limit(1);
  if (!user) {
    [user] = await db
      .insert(schema.users)
      .values({ phone, role: isBootstrapAdmin ? "admin" : "client" })
      .returning();
    await audit(user.id, "user.registered", "user", user.id);
  } else if (isBootstrapAdmin && user.role !== "admin") {
    [user] = await db.update(schema.users).set({ role: "admin" }).where(eq(schema.users.id, user.id)).returning();
    await audit(user.id, "user.role_bootstrap_admin", "user", user.id);
  }

  if (!user.isActive) {
    return { step: "phone", error: "هذا الحساب موقوف. تواصل مع إدارة المنصة." };
  }

  // مسودات الضيف (إن وُجدت) تنتقل إلى الحساب الذي دخل به
  const current = await getCurrentUser();
  if (current && !current.phone) await mergeGuestInto(current.id, user.id);

  await db.update(schema.users).set({ lastLoginAt: new Date() }).where(eq(schema.users.id, user.id));
  await createSession(user.id);
  await audit(user.id, "user.login", "user", user.id);

  if (!user.fullName) redirect(`/welcome?next=${encodeURIComponent(next ?? homeFor(user.role, user.accountType))}`);
  redirect(next ?? homeFor(user.role, user.accountType));
}

/** إجراء واحد للمرحلتين — يحدد المرحلة من الحقل intent */
export async function loginAction(prev: LoginState, formData: FormData): Promise<LoginState> {
  const intent = formData.get("intent");
  if (intent === "verify") return verifyCode(prev, formData);
  if (intent === "staff") return verifyStaff(prev, formData);
  return requestCode(prev, formData);
}

export async function logout() {
  await destroySession();
  redirect("/");
}

export type ProfileState = { error?: string; errors?: Record<string, string>; saved?: boolean };

/** حفظ الاسم والمحافظة والبريد */
export async function saveProfile(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const fullName = String(formData.get("fullName") ?? "").trim();
  const governorate = String(formData.get("governorate") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const errors: Record<string, string> = {};
  if (fullName.length < 3 || fullName.length > 120) errors.fullName = "أدخل الاسم الكامل (3 أحرف على الأقل)";
  if (!governorates.some((g) => g.value === governorate)) errors.governorate = "اختر المحافظة";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = "بريد إلكتروني غير صحيح";
  if (Object.keys(errors).length) return { errors };

  const db = await getDb();
  await db
    .update(schema.users)
    .set({ fullName, governorate, email: email || null })
    .where(eq(schema.users.id, user.id));
  await audit(user.id, "user.profile_updated", "user", user.id);

  const next = safeNext(String(formData.get("next") ?? ""));
  if (next) redirect(next);
  return { saved: true };
}

/** يمنع إعادة التوجيه لمواقع خارجية */
function safeNext(value: string): string | null {
  return value.startsWith("/") && !value.startsWith("//") ? value : null;
}
