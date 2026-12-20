import { getCurrentUser } from "@/lib/auth/session";
import { downloadUrl } from "@/lib/storage";
import { getPlan, planKindOf } from "@/lib/takeoff/plans";
import { loadPlan, PlanReadError } from "@/lib/quantities/plan/load";

/** صورة الصفحة للمخطط الممسوح أو الصورة المرفوعة — لصاحب المخطط وللإدارة فقط */
export async function GET(request: Request, ctx: RouteContext<"/api/quantities/plans/[planId]/image">) {
  const { planId } = await ctx.params;
  const user = await getCurrentUser();
  // أدوات المنصة للأعضاء فقط (حساب برقم هاتف)
  if (!user?.phone) return new Response("سجّل الدخول", { status: 401 });
  const plan = await getPlan(user, planId);
  if (!plan) return new Response("غير موجود", { status: 404 });
  if (planKindOf(plan.mime) === "image") return Response.redirect(new URL(await downloadUrl(plan.storageKey, plan.fileName), request.url), 302);
  const page = Math.max(1, Math.min(9999, Math.floor(Number(new URL(request.url).searchParams.get("page")) || 1)));
  try {
    const { png } = await loadPlan(plan, page);
    if (!png) return new Response("لا توجد صورة لهذه الصفحة", { status: 404 });
    return new Response(png as BodyInit, { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (e) {
    if (e instanceof PlanReadError) return new Response(e.message, { status: 422 });
    return new Response("تعذّرت قراءة المخطط", { status: 500 });
  }
}
