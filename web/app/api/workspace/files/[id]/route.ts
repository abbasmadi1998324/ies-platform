import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { downloadUrl } from "@/lib/storage";
import { getAgreement } from "@/lib/market/agreements";
import { getWorkspace, workspaceRole } from "@/lib/market/workspace";
import { audit } from "@/lib/audit";

/** تنزيل ملف من مساحة العمل — لطرفي الطلب فقط (لا وصول اعتيادي للإدارة). يُسجَّل كل تنزيل */
export async function GET(request: Request, ctx: RouteContext<"/api/workspace/files/[id]">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user || !user.phone) return new Response("يجب تسجيل الدخول", { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("غير موجود", { status: 404 });
  const db = await getDb();
  const [f] = await db.select().from(schema.workspaceFiles).where(and(eq(schema.workspaceFiles.id, id), isNull(schema.workspaceFiles.archivedAt))).limit(1);
  const ws = f ? await getWorkspace(f.workspaceId) : null;
  const a = ws ? await getAgreement(ws.agreementId) : null;
  const role = a ? await workspaceRole(user, a) : null;
  if (!f || !role) return new Response("غير موجود", { status: 404 });
  await audit(user.id, "workspace.file_downloaded", "workspace_file", f.id, { side: role.side });
  return Response.redirect(new URL(await downloadUrl(f.storageKey, f.fileName), request.url), 302);
}
