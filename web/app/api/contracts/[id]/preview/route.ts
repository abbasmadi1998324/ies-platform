import { getCurrentUser } from "@/lib/auth/session";
import { getOwnedContract } from "@/lib/contracts/queries";
import { contractFontCss } from "@/lib/contracts/pdf";
import { renderContractHtml } from "@/lib/contracts/v1/render";
import { normalizeContract } from "@/lib/contracts/v1/types";
import { isSpec, normalizeSpec } from "@/lib/contracts/spec";
import { renderSpecHtml } from "@/lib/contracts/render-spec";

/** معاينة العقد بصيغته النهائية في المتصفح — لصاحب العقد فقط */
export async function GET(_request: Request, ctx: RouteContext<"/api/contracts/[id]/preview">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  // أدوات المنصة للأعضاء فقط (حساب برقم هاتف)
  if (!user?.phone) return new Response("يجب تسجيل الدخول", { status: 401 });
  const contract = await getOwnedContract(user, id);
  if (!contract) return new Response("غير موجود", { status: 404 });

  const opts = { number: contract.number, fontCss: await contractFontCss(), draft: contract.status === "draft" };
  // العقود الصادرة بالنظام السابق تُعرض بصيغتها الأصلية
  const html = isSpec(contract.data) ? renderSpecHtml(normalizeSpec(contract.data), opts) : renderContractHtml(normalizeContract(contract.data), opts);
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      // المستند لا يحتاج سكربتات ولا موارد خارجية
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:",
      "X-Frame-Options": "SAMEORIGIN",
    },
  });
}
