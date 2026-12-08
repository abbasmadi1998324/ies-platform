import { getCurrentUser } from "@/lib/auth/session";
import { agreementNumber, agreementRole, getAgreement, recordEvent, versionOf } from "@/lib/market/agreements";
import { downloadUrl } from "@/lib/storage";
import { audit } from "@/lib/audit";

/** تحميل ملف PDF لنسخة معتمدة من الاتفاق (?v=) — لطرفي الاتفاق والإدارة فقط */
export async function GET(request: Request, ctx: RouteContext<"/api/agreements/[id]/pdf">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user || !user.phone) return new Response("يجب تسجيل الدخول", { status: 401 });
  const a = /^[0-9a-f-]{36}$/i.test(id) ? await getAgreement(id) : null;
  const role = a ? await agreementRole(user, a) : null;
  if (!a || !role) return new Response("غير موجود", { status: 404 });
  const wanted = Number(new URL(request.url).searchParams.get("v")) || a.approvedVersion;
  const v = wanted ? await versionOf(a.id, wanted) : null;
  if (!v?.pdfKey || !v.approvedAt) return new Response("غير موجود", { status: 404 });
  await recordEvent({ agreementId: a.id, version: v.version, action: "pdf_downloaded", side: role.side, actorId: user.id });
  await audit(user.id, "agreement.pdf_downloaded", "agreement", a.id, { version: v.version });
  return Response.redirect(new URL(await downloadUrl(v.pdfKey, `اتفاق-${agreementNumber(a.number)}-نسخة${v.version}.pdf`), request.url), 302);
}
