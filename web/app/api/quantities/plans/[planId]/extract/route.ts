import { resolveConfig } from "@/config/quantities";
import { getCurrentUser } from "@/lib/auth/session";
import { extractPlan } from "@/lib/quantities/extract";
import { loadPlan, PlanReadError } from "@/lib/quantities/plan/load";
import { getPlan } from "@/lib/takeoff/plans";

/**
 * الاستخراج التلقائي للعناصر من صفحة مخطط — لصاحب المخطط وللإدارة فقط.
 * ?page=رقم الصفحة &mpu=متر لكل وحدة رسم (المقياس الفعّال في العارض: المعايرة اليدوية إن وُجدت وإلا المكتشف).
 * ?auto=1 (للعارض ثلاثي الأبعاد): إن لم تُكتشف جدران في الصفحة المطلوبة نبحث في بقية صفحات الملف عن أول صفحة فيها مسقط.
 * الرد يضيف: page (الصفحة المعروضة فعلاً)، pages، reason عند الفشل (scanned | no-scale | no-walls)، scaleMethod.
 * لا يُحفظ شيء في هذه المرحلة؛ الحفظ والتصحيح في المرحلة 3.
 */

const MIN_WALLS = 4;
const SEARCH_MAX_PAGES = 20;
const SEARCH_BUDGET_MS = 25_000;

type Plan = NonNullable<Awaited<ReturnType<typeof getPlan>>>;

async function extractPage(plan: Plan, page: number, given: number, withScaleNotes: boolean) {
  const { view, drawing } = await loadPlan(plan, page);
  const mpu = given > 0 ? given : (view.scale.chosen?.metersPerUnit ?? 0);
  const result = extractPlan(drawing, mpu, resolveConfig(), plan.fileName);
  const scanned = view.scale.scanned;
  const reason = result.model.walls.length >= MIN_WALLS ? null : scanned ? "scanned" : mpu <= 0 ? "no-scale" : "no-walls";
  // ملاحظات المقياس (مثل التقدير من سماكة الجدران) تظهر مع ملاحظات القراءة في العارض ثلاثي الأبعاد؛ شاشة الحصر تعرضها بنفسها
  const warnings = withScaleNotes ? [...view.scale.warnings.filter((w) => !result.warnings.includes(w)), ...result.warnings] : result.warnings;
  return {
    ...result,
    warnings,
    page,
    pages: drawing.pages ?? 1,
    reason,
    scaleMethod: given > 0 ? "manual" : (view.scale.chosen?.method ?? null),
  };
}

export async function GET(request: Request, ctx: RouteContext<"/api/quantities/plans/[planId]/extract">) {
  const { planId } = await ctx.params;
  const user = await getCurrentUser();
  // أدوات المنصة للأعضاء فقط (حساب برقم هاتف)
  if (!user?.phone) return Response.json({ error: "سجّل الدخول لعرض المخطط." }, { status: 401 });
  const plan = await getPlan(user, planId);
  if (!plan) return Response.json({ error: "المخطط غير موجود." }, { status: 404 });
  const q = new URL(request.url).searchParams;
  const page = Math.max(1, Math.min(9999, Math.floor(Number(q.get("page")) || 1)));
  const givenRaw = Number(q.get("mpu"));
  const given = Number.isFinite(givenRaw) && givenRaw > 0 ? givenRaw : 0;
  const auto = q.get("auto") === "1";
  try {
    const first = await extractPage(plan, page, given, auto);
    let out = first;
    if (auto && first.reason && first.pages > 1) {
      const t0 = Date.now();
      const order = Array.from({ length: Math.min(first.pages, SEARCH_MAX_PAGES) }, (_, i) => i + 1).filter((p) => p !== page);
      for (const p of order) {
        if (Date.now() - t0 > SEARCH_BUDGET_MS) break;
        try {
          const r = await extractPage(plan, p, given, auto);
          if (!r.reason) {
            out = { ...r, warnings: [`لم تُكتشف جدران في الصفحة ${page}، فعُرضت الصفحة ${p} التي فيها المسقط الأفقي.`, ...r.warnings] };
            break;
          }
        } catch {
          // صفحة تالفة أو غير مقروءة: نكمل البحث
        }
      }
    }
    return Response.json(out, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof PlanReadError) return Response.json({ error: e.message }, { status: 422 });
    console.error("quantities.plan.extract", e);
    return Response.json({ error: "تعذّر استخراج العناصر من المخطط." }, { status: 500 });
  }
}
