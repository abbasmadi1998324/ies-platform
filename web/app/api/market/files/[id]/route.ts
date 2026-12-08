import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { downloadUrl } from "@/lib/storage";
import { getRequestRow, providerRequestAccess } from "@/lib/market/requests";
import { audit } from "@/lib/audit";

/** تحميل ملف طلب: لصاحب الطلب، ولمقدمي الخدمة المطابقين أو من قدّم عرضاً، وللإدارة */
export async function GET(request: Request, ctx: RouteContext<"/api/market/files/[id]">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("يجب تسجيل الدخول", { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("غير موجود", { status: 404 });
  const db = await getDb();
  const [f] = await db.select().from(schema.marketRequestFiles).where(eq(schema.marketRequestFiles.id, id)).limit(1);
  if (!f || f.archivedAt) return new Response("غير موجود", { status: 404 });
  const row = await getRequestRow(f.requestId);
  if (!row) return new Response("غير موجود", { status: 404 });
  let allowed = row.request.clientId === user.id || (user.role === "admin" && !!user.phone);
  if (!allowed && user.phone && row.request.status !== "draft") allowed = !!(await providerRequestAccess(user, row.request.id));
  if (!allowed) return new Response("غير موجود", { status: 404 });
  await audit(user.id, "market_request.file_downloaded", "market_request_file", f.id);
  return Response.redirect(new URL(await downloadUrl(f.storageKey, f.fileName), request.url), 302);
}
