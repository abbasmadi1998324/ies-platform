"use server";

import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { User } from "@/lib/db/schema";
import { toE164Iraq } from "@/lib/auth/phone";
import { clientIp, createSession, getCurrentUser, homeFor, requireUser, revokeOtherSessions } from "@/lib/auth/session";
import { mergeGuestInto } from "@/lib/auth/guest";
import {
  ACCOUNT_TYPES,
  authenticate,
  changePassword,
  countAttempts,
  findUserByPhone,
  recordAttempt,
  registerUser,
  registrationProblems,
  resetPasswordByOtp,
  setupLegacyPassword,
  type AccountType,
} from "@/lib/auth/accounts";
import { otpAvailable, requestOtp, verifyOtp } from "@/lib/auth/otp-provider";
import { governorates } from "@/lib/data/request-fields";
import { audit } from "@/lib/audit";

const safeNext = (v: unknown) => (typeof v === "string" && v.startsWith("/") && !v.startsWith("//") ? v : null);
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");

/** فتح الجلسة ونقل مسودات الضيف ثم التوجيه */
async function enter(user: User, next: string | null): Promise<never> {
  const current = await getCurrentUser();
  if (current && !current.phone && current.id !== user.id) await mergeGuestInto(current.id, user.id);
  await createSession(user.id);
  await audit(user.id, "user.login", "user", user.id, { method: "password" });
  if (user.mustChangePassword) redirect(`/account/password?forced=1&next=${encodeURIComponent(next ?? homeFor(user.role, user.accountType))}`);
  if (!user.fullName) redirect(`/welcome?next=${encodeURIComponent(next ?? homeFor(user.role, user.accountType))}`);
  redirect(next ?? homeFor(user.role, user.accountType));
}

/* ───────────── الدخول ───────────── */

/**
 * setup: حساب عميل من النسخة السابقة بلا كلمة مرور — يُرسل رمز تحقق للرقم، ولا تُعيَّن كلمة المرور إلا بالرمز.
 * manual: لا توجد خدمة رسائل — الاستعادة عبر الإدارة بعد التأكد من الهوية.
 */
export type PasswordLoginState = { step: "login" | "setup" | "manual"; phone?: string; phoneInput?: string; error?: string; info?: string; devCode?: string };

export async function passwordLogin(prev: PasswordLoginState, fd: FormData): Promise<PasswordLoginState> {
  const next = safeNext(fd.get("next"));
  const ip = await clientIp();

  if (str(fd, "intent") === "resend") {
    if (prev.step !== "setup" || !prev.phone) return { step: "login" };
    const sent = await requestOtp({ phone: prev.phone, purpose: "legacy_claim", ip });
    return sent.ok ? { ...prev, error: undefined, info: "أُرسل رمز جديد.", devCode: sent.devCode } : { ...prev, error: sent.error, devCode: undefined };
  }
  if (str(fd, "intent") === "setup") {
    if (prev.step !== "setup" || !prev.phone) return { step: "login" };
    const password = str(fd, "password");
    if (password !== str(fd, "confirm")) return { ...prev, error: "كلمتا المرور غير متطابقتين.", devCode: undefined, info: undefined };
    if ((await countAttempts("phone", prev.phone, "verify_fail", 10)) >= 8) return { step: "login", error: "محاولات خاطئة كثيرة. حاول بعد 10 دقائق." };
    const check = await verifyOtp({ phone: prev.phone, purpose: "legacy_claim", code: str(fd, "code") });
    if (!check.ok) {
      await recordAttempt(prev.phone, "verify_fail", ip);
      return { ...prev, error: check.error, devCode: undefined, info: undefined };
    }
    const r = await setupLegacyPassword(prev.phone, password, ip, { otpVerified: true });
    if (!r.ok) return { ...prev, error: r.error, devCode: undefined, info: undefined };
    return enter(r.user, next);
  }

  const phoneInput = str(fd, "phone");
  const phone = toE164Iraq(phoneInput);
  if (!phone) return { step: "login", phoneInput, error: "أدخل رقم موبايل عراقي صحيح، مثل 07801234567" };
  const password = str(fd, "password");
  if (!password) return { step: "login", phoneInput, error: "أدخل كلمة المرور." };

  const r = await authenticate(phone, password, ip);
  if (r.ok) return enter(r.user, next);
  if (r.setup) {
    // معرفة الرقم وحدها لا تكفي: رمز تحقق يصل إلى الرقم نفسه، أو الاستعادة عبر الإدارة
    if (!otpAvailable()) return { step: "manual", phone };
    const sent = await requestOtp({ phone, purpose: "legacy_claim", ip });
    if (!sent.ok) return { step: "setup", phone, error: sent.error };
    return { step: "setup", phone, info: "أرسلنا رمز تحقق إلى رقمك.", devCode: sent.devCode };
  }
  return { step: "login", phoneInput, error: r.error };
}

/* ───────────── إنشاء حساب ───────────── */

/**
 * إنشاء حساب على خطوتين: (1) فحص البيانات ثم إرسال رمز تحقق إلى الرقم، (2) إدخال الرمز ثم إنشاء الحساب.
 * لا يُنشأ أي حساب برقم لم يثبت المستخدم ملكيته.
 */
export type RegisterState = { step?: "details" | "code"; phone?: string; errors?: Record<string, string>; values?: Record<string, string>; info?: string; devCode?: string };

export async function register(prev: RegisterState, fd: FormData): Promise<RegisterState> {
  const values = { fullName: str(fd, "fullName"), phone: str(fd, "phone"), accountType: str(fd, "accountType"), governorate: str(fd, "governorate") };
  const phone = toE164Iraq(values.phone);
  const ip = await clientIp();
  const errors: Record<string, string> = {};
  if (!phone) errors.phone = "أدخل رقم موبايل عراقي صحيح، مثل 07801234567";
  if (!governorates.some((g) => g.value === values.governorate)) errors.governorate = "اختر المحافظة.";
  if (str(fd, "password") !== str(fd, "confirm")) errors.confirm = "كلمتا المرور غير متطابقتين.";
  if (!(values.accountType in ACCOUNT_TYPES)) errors.accountType = "اختر نوع الحساب.";
  if (Object.keys(errors).length || !phone) return { step: "details", errors, values };

  const current = await getCurrentUser();
  if (current?.phone) return { step: "details", errors: { form: "أنت مسجّل الدخول بحساب آخر. سجّل الخروج أولاً." }, values };
  const input = { phone, fullName: values.fullName, password: str(fd, "password"), accountType: values.accountType as AccountType, governorate: values.governorate, acceptTerms: fd.get("acceptTerms") === "on" };
  const problems = await registrationProblems(input);
  if (Object.keys(problems).length) return { step: "details", errors: problems, values };
  if (!otpAvailable()) return { step: "details", errors: { form: "إنشاء الحسابات متوقف مؤقتاً لحين تفعيل خدمة رسائل التحقق من رقم الهاتف." }, values };

  const intent = str(fd, "intent");
  // الخطوة 1 (أو تغيّر الرقم، أو طلب إعادة الإرسال): إرسال الرمز
  if (prev.step !== "code" || prev.phone !== phone || intent === "resend") {
    const sent = await requestOtp({ phone, purpose: "register", ip });
    if (!sent.ok) return { step: prev.step === "code" && prev.phone === phone ? "code" : "details", phone: prev.phone, errors: { form: sent.error }, values };
    return { step: "code", phone, values, info: `أرسلنا رمز تحقق من 6 أرقام إلى ${values.phone}.`, devCode: sent.devCode };
  }

  // الخطوة 2: التحقق من الرمز ثم إنشاء الحساب
  if ((await countAttempts("phone", phone, "verify_fail", 10)) >= 8) return { step: "code", phone, errors: { code: "محاولات خاطئة كثيرة. حاول بعد 10 دقائق." }, values };
  const check = await verifyOtp({ phone, purpose: "register", code: str(fd, "code") });
  if (!check.ok) {
    await recordAttempt(phone, "verify_fail", ip);
    return { step: "code", phone, errors: { code: check.error }, values };
  }
  const r = await registerUser(input, ip, current && !current.phone ? current.id : null, { otpVerified: true });
  if (!r.ok) return { step: "details", errors: r.errors, values };
  await createSession(r.user.id);
  const next = safeNext(fd.get("next"));
  redirect(next ?? homeFor(r.user.role, r.user.accountType));
}

/* ───────────── كلمة المرور ───────────── */

export type ChangePasswordState = { errors?: Record<string, string>; saved?: boolean };

export async function changePasswordAction(_prev: ChangePasswordState, fd: FormData): Promise<ChangePasswordState> {
  const user = await requireUser(undefined, "/account/password");
  const next = str(fd, "password");
  if (next !== str(fd, "confirm")) return { errors: { confirm: "كلمتا المرور غير متطابقتين." } };
  const r = await changePassword(user.id, fd.has("current") ? str(fd, "current") : null, next);
  if (!r.ok) return { errors: r.errors };
  await revokeOtherSessions(user.id);
  const after = safeNext(fd.get("next"));
  if (after) redirect(after);
  return { saved: true };
}

export type ForgotState = { step: "phone" | "code" | "manual"; phone?: string; error?: string; info?: string; devCode?: string };

/** نسيت كلمة المرور: برمز OTP عند تفعيل مزوّد الرسائل، وإلا عبر الإدارة */
export async function forgotPassword(prev: ForgotState, fd: FormData): Promise<ForgotState> {
  if (!otpAvailable()) return { step: "manual" };
  const ip = await clientIp();

  if (str(fd, "intent") === "reset") {
    if (prev.step !== "code" || !prev.phone) return { step: "phone" };
    const code = str(fd, "code").replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, "");
    const password = str(fd, "password");
    if (password !== str(fd, "confirm")) return { ...prev, error: "كلمتا المرور غير متطابقتين.", devCode: undefined };
    if ((await countAttempts("phone", prev.phone, "verify_fail", 10)) >= 8) return { step: "phone", error: "محاولات خاطئة كثيرة. حاول بعد 10 دقائق." };
    const check = await verifyOtp({ phone: prev.phone, purpose: "reset", code });
    if (!check.ok) {
      await recordAttempt(prev.phone, "verify_fail", ip);
      return check.exhausted ? { step: "phone", error: check.error } : { ...prev, error: check.error, devCode: undefined };
    }
    const r = await resetPasswordByOtp(prev.phone, password);
    if (!r.ok) return { ...prev, error: r.error, devCode: undefined };
    return enter(r.user, null);
  }

  const phone = toE164Iraq(str(fd, "phone"));
  if (!phone) return { step: "phone", error: "أدخل رقم موبايل عراقي صحيح." };
  const user = await findUserByPhone(phone);
  // نفس الرد سواء وُجد الحساب أم لا (لا نكشف الأرقام المسجلة)
  if (!user || !user.isActive) return { step: "code", phone, info: "إن كان الرقم مسجلاً فسيصلك رمز التحقق." };
  const sent = await requestOtp({ phone, purpose: "reset", ip, channel: fd.get("channel") === "whatsapp" ? "whatsapp" : "sms" });
  if (!sent.ok) return { step: "phone", error: sent.error };
  return { step: "code", phone, info: "إن كان الرقم مسجلاً فسيصلك رمز التحقق.", devCode: sent.devCode };
}

/* ───────────── نوع الحساب ───────────── */

/** تحويل حساب عميل إلى مقدم خدمة (مهندس أو شركة) — لا يُحذف شيء من طلباته السابقة */
export async function becomeProvider(fd: FormData) {
  const user = await requireUser(undefined, "/account");
  const type = str(fd, "type");
  if (type !== "engineer" && type !== "company") return;
  if (user.role !== "client") return;
  if (user.accountType === "engineer" || user.accountType === "company") redirect("/provider");
  const db = await getDb();
  await db.update(schema.users).set({ accountType: type }).where(eq(schema.users.id, user.id));
  await audit(user.id, "user.account_type_changed", "user", user.id, { from: user.accountType ?? null, to: type });
  redirect("/provider");
}

/* ───────────── توثيق رقم الهاتف لحساب موجود ───────────── */

export type VerifyPhoneState = { step: "send" | "code"; error?: string; info?: string; devCode?: string; done?: boolean };

/** حسابات أُنشئت قبل تفعيل التحقق: إثبات ملكية الرقم برمز OTP (شرط للصلاحيات الحساسة) */
export async function verifyMyPhone(prev: VerifyPhoneState, fd: FormData): Promise<VerifyPhoneState> {
  const user = await requireUser(undefined, "/account/verify-phone");
  if (user.phoneVerified) return { step: "send", done: true };
  const ip = await clientIp();
  if (str(fd, "intent") === "verify" && prev.step === "code") {
    if ((await countAttempts("phone", user.phone, "verify_fail", 10)) >= 8) return { ...prev, error: "محاولات خاطئة كثيرة. حاول بعد 10 دقائق.", devCode: undefined };
    const check = await verifyOtp({ phone: user.phone, purpose: "verify_phone", code: str(fd, "code") });
    if (!check.ok) {
      await recordAttempt(user.phone, "verify_fail", ip);
      return { step: check.exhausted ? "send" : "code", error: check.error };
    }
    const db = await getDb();
    await db.update(schema.users).set({ phoneVerifiedAt: new Date() }).where(eq(schema.users.id, user.id));
    await audit(user.id, "user.phone_verified", "user", user.id);
    const after = safeNext(fd.get("next"));
    if (after) redirect(after);
    return { step: "send", done: true };
  }
  const sent = await requestOtp({ phone: user.phone, purpose: "verify_phone", ip });
  if (!sent.ok) return { step: prev.step, error: sent.error };
  return { step: "code", info: "أرسلنا رمز تحقق إلى رقمك.", devCode: sent.devCode };
}
