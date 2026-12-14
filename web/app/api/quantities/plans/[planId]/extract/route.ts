import { resolveConfig } from "@/config/quantities";
import { getCurrentUser } from "@/lib/auth/session";
import { extractPlan } from "@/lib/quantities/extract";
import { loadPlan, PlanReadError } from "@/lib/quantities/plan/load";
import { getPlan } from "@/lib/takeoff/plans";

/**
 * الاستخراج التلقائي للعناصر من صفحة مخطط — لصاحب المخطط وللإدارة فقط.
 * ?page=رقم الصفحة &mpu=متر لكل وحدة رسم (المقياس الفعّال في العارض: المعايرة اليدوية إن وُجدت وإلا المكتشف).
 * لا يُحفظ شيء في هذه المرحلة؛ الحفظ والتصحيح في المرحلة 3.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/quantities/plans/[planId]/extract">) {
  const { planId } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "سجّل الدخول لعرض المخطط." }, { status: 401 });
  const plan = await getPlan(user, planId);
  if (!plan) return Response.json({ error: "المخطط غير موجود." }, { status: 404 });
  const q = new URL(request.url).searchParams;
  const page = Math.max(1, Math.min(9999, Math.floor(Number(q.get("page")) || 1)));
  try {
    const { view, drawing } = await loadPlan(plan, page);
    const given = Number(q.get("mpu"));
    const mpu = Number.isFinite(given) && given > 0 ? given : (view.scale.chosen?.metersPerUnit ?? 0);
    const result = extractPlan(drawing, mpu, resolveConfig(), plan.fileName);
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof PlanReadError) return Response.json({ error: e.message }, { status: 422 });
    console.error("quantities.plan.extract", e);
    return Response.json({ error: "تعذّر استخراج العناصر من المخطط." }, { status: 500 });
  }
}
