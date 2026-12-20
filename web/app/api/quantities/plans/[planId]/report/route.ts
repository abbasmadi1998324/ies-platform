import { resolveConfig, type ConfigOverrides } from "@/config/quantities";
import { getCurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { computeQuantities } from "@/lib/quantities/engine";
import type { QModel } from "@/lib/quantities/model";
import { renderTakeoffReport } from "@/lib/quantities/report-doc";
import { getPlan } from "@/lib/takeoff/plans";
import { pdfResponse } from "@/lib/tools/shared/export";

const MAX_BYTES = 2_000_000;

/**
 * تقرير PDF لحصر الكميات من المخطط — لصاحب المخطط فقط.
 * يستقبل النموذج بعد تصحيح المستخدم والإعدادات المعدّلة، ويعيد الحساب في الخادم بالمحرك نفسه (لا يثق بنتائج المتصفح).
 * لا يُحفظ شيء.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/quantities/plans/[planId]/report">) {
  const { planId } = await ctx.params;
  const user = await getCurrentUser();
  // أدوات المنصة للأعضاء فقط (حساب برقم هاتف)
  if (!user?.phone) return new Response("سجّل الدخول لإصدار التقرير.", { status: 401 });
  const plan = await getPlan(user, planId);
  if (!plan) return new Response("المخطط غير موجود.", { status: 404 });

  const raw = await request.text();
  if (raw.length > MAX_BYTES) return new Response("حجم البيانات كبير جداً.", { status: 413 });
  let body: { model?: QModel; overrides?: ConfigOverrides; missing?: unknown };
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
    const html = await renderTakeoffReport(result, cfg, { fileName: plan.fileName, missing, preparedBy: user.fullName });
    await audit(user.id, "quantities.report_downloaded", "takeoff_plan", plan.id);
    return pdfResponse(html, `حصر-كميات-${plan.id.slice(0, 8)}`, "تقرير حصر الكميات من المخطط");
  } catch (e) {
    console.error("quantities.plan.report", e);
    return new Response("تعذّر حساب الكميات بهذه البيانات.", { status: 422 });
  }
}
