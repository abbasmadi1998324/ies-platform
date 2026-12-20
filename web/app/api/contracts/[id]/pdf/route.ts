import { getCurrentUser } from "@/lib/auth/session";
import { contractVersions, getOwnedContract } from "@/lib/contracts/queries";
import { downloadUrl } from "@/lib/storage";
import { audit } from "@/lib/audit";

/** تحميل ملف العقد الصادر (آخر نسخة أو النسخة ?v=) — لصاحب العقد فقط */
export async function GET(request: Request, ctx: RouteContext<"/api/contracts/[id]/pdf">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  // أدوات المنصة للأعضاء فقط (حساب برقم هاتف)
  if (!user?.phone) return new Response("يجب تسجيل الدخول", { status: 401 });
  const contract = await getOwnedContract(user, id);
  if (!contract || !contract.number) return new Response("غير موجود", { status: 404 });

  const versions = await contractVersions(contract.id);
  const wanted = Number(new URL(request.url).searchParams.get("v"));
  const version = wanted ? versions.find((v) => v.version === wanted) : versions[0];
  if (!version) return new Response("غير موجود", { status: 404 });

  await audit(user.id, "contract.downloaded", "contract", contract.id, { version: version.version });
  const name = `عقد-${contract.number}${versions.length > 1 ? `-نسخة${version.version}` : ""}.pdf`;
  return Response.redirect(new URL(await downloadUrl(version.storageKey, name), request.url), 302);
}
