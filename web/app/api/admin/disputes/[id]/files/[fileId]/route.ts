import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { downloadUrl } from "@/lib/storage";
import { activeGrant, getDispute, logAccess } from "@/lib/market/completion";
import { audit } from "@/lib/audit";

const UUID_RE = /^[0-9a-f-]{36}$/i;

/** تنزيل ملف من مساحة عمل عليها نزاع — للإدارة فقط وبعد تسجيل سبب الاطلاع. يُسجَّل كل تنزيل في سجل الاطلاع */
export async function GET(request: Request, ctx: RouteContext<"/api/admin/disputes/[id]/files/[fileId]">) {
  const { id, fileId } = await ctx.params;
  const user = await getCurrentUser();
  if (!user || !user.phone) return new Response("يجب تسجيل الدخول", { status: 401 });
  if (user.role !== "admin") return new Response("غير موجود", { status: 404 });
  if (!UUID_RE.test(id) || !UUID_RE.test(fileId)) return new Response("غير موجود", { status: 404 });
  const d = await getDispute(id);
  if (!d) return new Response("غير موجود", { status: 404 });
  const grant = await activeGrant(d.id, user.id);
  if (!grant) return new Response("سجّل سبب الاطلاع أولاً", { status: 403 });
  const db = await getDb();
  const [f] = await db
    .select()
    .from(schema.workspaceFiles)
    .where(and(eq(schema.workspaceFiles.id, fileId), eq(schema.workspaceFiles.workspaceId, d.workspaceId)))
    .limit(1);
  if (!f) return new Response("غير موجود", { status: 404 });
  await logAccess({ disputeId: d.id, adminId: user.id, action: "download", reason: grant.reason, refId: f.id });
  await audit(user.id, "dispute.file_downloaded", "workspace_file", f.id, { dispute: d.id });
  return Response.redirect(new URL(await downloadUrl(f.storageKey, f.fileName), request.url), 302);
}
