import { getCurrentUser } from "@/lib/auth/session";
import { downloadUrl } from "@/lib/storage";
import { getPlan } from "@/lib/takeoff/plans";

/** تحميل المخطط المعماري المرفوع — لصاحبه وللإدارة (للمراجعة الهندسية) */
export async function GET(_request: Request, ctx: RouteContext<"/api/takeoff/plans/[planId]">) {
  const { planId } = await ctx.params;
  const user = await getCurrentUser();
  // أدوات المنصة للأعضاء فقط (حساب برقم هاتف)
  if (!user?.phone) return new Response("يجب تسجيل الدخول", { status: 401 });
  const plan = await getPlan(user, planId);
  if (!plan) return new Response("غير موجود", { status: 404 });
  return Response.redirect(new URL(await downloadUrl(plan.storageKey, plan.fileName), _request.url), 302);
}
