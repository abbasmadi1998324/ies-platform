import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { downloadUrl } from "@/lib/storage";
import { providerContext } from "@/lib/market/provider-account";
import { audit } from "@/lib/audit";

/** تحميل وثيقة تحقق: لصاحبها (أو محرري شركته) وللإدارة فقط */
export async function GET(request: Request, ctx: RouteContext<"/api/provider/documents/[id]">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user?.phone) return new Response("يجب تسجيل الدخول", { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("غير موجود", { status: 404 });
  const db = await getDb();
  const [d] = await db.select().from(schema.verificationDocuments).where(eq(schema.verificationDocuments.id, id)).limit(1);
  if (!d) return new Response("غير موجود", { status: 404 });
  let allowed = user.role === "admin";
  if (!allowed) {
    const pc = await providerContext(user);
    allowed = (pc.kind === "engineer" && d.ownerType === "engineer" && d.ownerId === user.id) || (pc.kind === "company" && pc.canEdit && d.ownerType === "company" && d.ownerId === pc.companyId);
  }
  if (!allowed) return new Response("غير موجود", { status: 404 });
  await audit(user.id, "provider.document_downloaded", "verification_document", d.id);
  return Response.redirect(new URL(await downloadUrl(d.storageKey, d.fileName), request.url), 302);
}
