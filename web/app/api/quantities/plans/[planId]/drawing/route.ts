import { getCurrentUser } from "@/lib/auth/session";
import { getPlan } from "@/lib/takeoff/plans";
import { loadPlan, PlanReadError } from "@/lib/quantities/plan/load";

/** المخطط بصيغة العرض مع اكتشاف المقياس — لصاحب المخطط وللإدارة فقط */
export async function GET(request: Request, ctx: RouteContext<"/api/quantities/plans/[planId]/drawing">) {
  const { planId } = await ctx.params;
  const user = await getCurrentUser();
  // أدوات المنصة للأعضاء فقط (حساب برقم هاتف)
  if (!user?.phone) return Response.json({ error: "سجّل الدخول لعرض المخطط." }, { status: 401 });
  const plan = await getPlan(user, planId);
  if (!plan) return Response.json({ error: "المخطط غير موجود." }, { status: 404 });
  const page = Math.max(1, Math.min(9999, Math.floor(Number(new URL(request.url).searchParams.get("page")) || 1)));
  try {
    const { view } = await loadPlan(plan, page);
    return Response.json(view, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof PlanReadError) return Response.json({ error: e.message }, { status: 422 });
    console.error("quantities.plan.read", e);
    return Response.json({ error: "تعذّرت قراءة المخطط." }, { status: 500 });
  }
}
