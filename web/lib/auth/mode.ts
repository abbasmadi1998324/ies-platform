import { toE164Iraq } from "@/lib/auth/phone";

/**
 * طريقة الدخول:
 * - الافتراضي حالياً: رقم الهاتف فقط (بدون رمز تحقق) للعملاء.
 * - LOGIN_OTP=on: إعادة تفعيل رمز التحقق عبر واتساب/SMS للجميع.
 * حسابات الإدارة والمهندسين تتطلب دائماً تحققاً إضافياً (رمز OTP أو كلمة مرور الفريق).
 */
export function otpRequired(): boolean {
  return process.env.LOGIN_OTP === "on";
}

/** أرقام المديرين الأوليين من ADMIN_PHONES (بصيغة E.164) */
export function adminPhoneList(): string[] {
  return (process.env.ADMIN_PHONES ?? "")
    .split(",")
    .map((p) => toE164Iraq(p.trim()))
    .filter((p): p is string => !!p);
}
