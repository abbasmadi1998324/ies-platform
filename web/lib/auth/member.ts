import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";

/**
 * أدوات المنصة (حاسبة الكلفة، حصر الكميات، العقود، المخطط 3D) للأعضاء المسجّلين فقط.
 * العضو = حساب برقم هاتف موثّق. حساب الضيف (بلا رقم) لا يُعد عضواً، ومسوداته القديمة تنتقل لحسابه عند الدخول.
 * أسعار المواد تبقى مفتوحة للجميع.
 */
export async function getMember(): Promise<(CurrentUser & { phone: string }) | null> {
  const user = await getCurrentUser();
  return user?.phone ? (user as CurrentUser & { phone: string }) : null;
}

export const MEMBER_ONLY = "سجّل دخولك أو أنشئ حساباً مجانياً حتى تستخدم أدوات المنصة.";
