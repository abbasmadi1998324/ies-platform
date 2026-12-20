import { and, count, eq, isNull } from "drizzle-orm";
import { cache } from "react";
import { getCurrentUser, homeFor } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";

/** ما يحتاجه شريط الجوال السفلي والجرس: الاسم الأول، وجهة «الطلبات» حسب نوع الحساب، وعدد الإشعارات غير المقروءة */
export type MobileMe = { loggedIn: boolean; firstName: string | null; requestsHref: string; unread: number };

/** مرة واحدة لكل طلب (الشريط والجرس والتحية يشتركون بنفس النتيجة) */
export const getMobileMe = cache(async function getMobileMe(): Promise<MobileMe> {
  const user = await getCurrentUser();
  if (!user?.phone) return { loggedIn: false, firstName: null, requestsHref: "/login?next=/my-requests", unread: 0 };
  const db = await getDb();
  const [[{ n }], [member]] = await Promise.all([
    db.select({ n: count() }).from(schema.notifications).where(and(eq(schema.notifications.userId, user.id), isNull(schema.notifications.readAt))),
    db
      .select({ c: schema.companyMembers.companyId })
      .from(schema.companyMembers)
      .where(and(eq(schema.companyMembers.userId, user.id), eq(schema.companyMembers.active, true)))
      .limit(1),
  ]);
  // نفس منطق منطقة الحساب: مقدّم الخدمة (مهندس/شركة/عضو فريق) إلى طلبات مقدّم الخدمة، العميل إلى طلباته، الإدارة إلى لوحتها
  const isProvider = user.accountType === "engineer" || user.accountType === "company" || (user.role === "client" && !!member);
  const requestsHref = user.role === "admin" ? "/admin/market-requests" : user.role === "client" ? (isProvider ? "/provider/requests" : "/my-requests") : homeFor(user.role, user.accountType);
  const firstName = user.fullName?.trim().split(/\s+/)[0] ?? null;
  return { loggedIn: true, firstName, requestsHref, unread: Number(n) };
});
