import { getCurrentUser } from "@/lib/auth/session";
import { getOwnedContract } from "@/lib/contracts/queries";
import { contractFontCss } from "@/lib/contracts/pdf";
import { renderContractHtml } from "@/lib/contracts/render";
import { normalizeContract } from "@/lib/contracts/types";

/** معاينة العقد بصيغته النهائية في المتصفح — لصاحب العقد فقط */
export async function GET(_request: Request, ctx: RouteContext<"/api/contracts/[id]/preview">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("يجب تسجيل الدخول", { status: 401 });
  const contract = await getOwnedContract(user, id);
  if (!contract) return new Response("غير موجود", { status: 404 });

  const html = renderContractHtml(normalizeContract(contract.data), {
    number: contract.number,
    fontCss: await contractFontCss(),
    draft: contract.status === "draft",
  });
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
