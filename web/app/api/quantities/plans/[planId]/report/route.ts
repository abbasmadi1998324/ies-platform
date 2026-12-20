import { resolveConfig, type ConfigOverrides } from "@/config/quantities";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { computeQuantities } from "@/lib/quantities/engine";
import type { QModel } from "@/lib/quantities/model";
import { renderTakeoffReport, type ReportPlan } from "@/lib/quantities/report-doc";
import { isReviewStatus } from "@/lib/quantities/review";
import type { TakeoffMode } from "@/lib/quantities/material-summary";
import { loadPlan } from "@/lib/quantities/plan/load";
import { checkDimensions, scaleMethodLabels } from "@/lib/quantities/plan/scale";
import { getPlan } from "@/lib/takeoff/plans";
import { pdfResponse } from "@/lib/tools/shared/export";

const MAX_BYTES = 2_000_000;

/**
 * تقرير PDF لحصر الكميات من المخطط — لصاحب المخطط فقط.
 * يستقبل النموذج بعد تصحيح المستخدم والإعدادات المعدّلة، ويعيد الحساب في الخادم بالمحرك نفسه (لا يثق بنتائج المتصفح).
 * لا يُحفظ شيء.
 */
/** أي خطأ غير متوقع يُسجَّل ويُعاد بنص واضح (وفي بيئة التطوير مع سببه) بدل رد فارغ */
export async function POST(request: Request, ctx: RouteContext<"/api/quantities/plans/[planId]/report">) {
  try {
    return await report(request, (await ctx.params).planId);
  } catch (e) {
    console.error("quantities.plan.report.unexpected", e);
    const why = process.env.NODE_ENV !== "production" ? ` (${(e as Error)?.message ?? e})` : "";
    return new Response(`تعذّر إصدار التقرير${why}.`, { status: 500 });
  }
}

async function report(request: Request, planId: string): Promise<Response> {
  const user = await getCurrentUser();
  // أدوات المنصة للأعضاء فقط (حساب برقم هاتف)
  if (!user?.phone) return new Response("سجّل الدخول لإصدار التقرير.", { status: 401 });
  const plan = await getPlan(user, planId);
  if (!plan) return new Response("المخطط غير موجود.", { status: 404 });

  const raw = await request.text();
  if (raw.length > MAX_BYTES) return new Response("حجم البيانات كبير جداً.", { status: 413 });
  let body: { model?: QModel; overrides?: ConfigOverrides; missing?: unknown; page?: unknown; mpu?: unknown; status?: unknown; mode?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("بيانات غير صالحة.", { status: 400 });
  }
  const m = body.model;
  if (!m || typeof m !== "object" || m.v !== 1 || !Array.isArray(m.walls) || !Array.isArray(m.rooms) || !Array.isArray(m.openings)) {
    return new Response("نموذج الحصر غير صالح.", { status: 400 });
  }
  const missing = Array.isArray(body.missing) ? body.missing.filter((x): x is string => typeof x === "string").slice(0, 20).map((s) => s.slice(0, 200)) : [];
  try {
    // resolveConfig يرفض القيم خارج حدودها ويبقي الافتراضية
    const cfg = resolveConfig(body.overrides && typeof body.overrides === "object" ? body.overrides : {});
    const result = computeQuantities(m, cfg);
    // المعايرة ومطابقة الأبعاد تُعاد في الخادم من الملف نفسه (لا يُوثق بأرقام المتصفح)
    let planInfo: ReportPlan | undefined;
    const page = Math.max(1, Math.min(9999, Math.floor(Number(body.page) || 1)));
    const givenMpu = Number(body.mpu);
    // الاعتماد الهندسي لغير العملاء فقط؛ غيرهم يُسجل «بعد مراجعة المستخدم» على الأكثر
    const asked = isReviewStatus(body.status) ? body.status : "auto";
    const status = asked === "approved" && user.role === "client" ? "reviewed" : asked;
    try {
      const { view, drawing } = await loadPlan(plan, page);
      const detected = view.scale.chosen;
      const mpu = Number.isFinite(givenMpu) && givenMpu > 0 ? givenMpu : (detected?.metersPerUnit ?? 0);
      const manual = !!detected && Math.abs(mpu / detected.metersPerUnit - 1) > 1e-9;
      planInfo = {
        model: m,
        status,
        approvedBy: status === "approved" ? user.fullName : null,
        scale: mpu > 0 ? { method: manual || !detected ? scaleMethodLabels.manual : scaleMethodLabels[detected.method], metersPerUnit: mpu, detail: manual ? "معايرة يدوية من المستخدم بنقطتين على بُعد معروف" : (detected?.detail ?? null) } : null,
        dimCheck: checkDimensions(drawing, mpu, cfg),
        page: drawing.page,
        pages: drawing.pages,
      };
    } catch {
      planInfo = { model: m, status, approvedBy: status === "approved" ? user.fullName : null, scale: null, dimCheck: [] };
    }
    const mode: TakeoffMode | undefined = body.mode === "structure" || body.mode === "finishes" ? body.mode : undefined;
    const html = await renderTakeoffReport(result, cfg, { fileName: plan.fileName, missing, preparedBy: user.fullName, plan: planInfo, mode });
    await audit(user.id, "quantities.report_downloaded", "takeoff_plan", plan.id);
    // اسم الملف في الترويسة بحروف لاتينية فقط (ترويسات HTTP لا تقبل العربية)؛ الاسم العربي يضعه المتصفح عند التنزيل
    return pdfResponse(html, `IES-takeoff-${plan.id.slice(0, 8)}`, "تقرير حصر الكميات من المخطط");
  } catch (e) {
    console.error("quantities.plan.report", e);
    const why = process.env.NODE_ENV !== "production" ? ` (${(e as Error)?.message ?? e})` : "";
    return new Response(`تعذّر إعداد التقرير بهذه البيانات${why}.`, { status: 422 });
  }
}
