import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { canView } from "@/lib/requests/core";
import { downloadUrl } from "@/lib/storage";
import { audit } from "@/lib/audit";

/** تحميل ملف: يتحقق من الجلسة والصلاحية ثم يحوّل إلى رابط موقّع مؤقت */
export async function GET(_request: Request, ctx: RouteContext<"/api/files/[id]">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("يجب تسجيل الدخول", { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("غير موجود", { status: 404 });

  const db = await getDb();
  const [row] = await db
    .select({ v: schema.documentVersions, d: schema.documents, r: schema.serviceRequests, del: schema.deliverables })
    .from(schema.documentVersions)
    .innerJoin(schema.documents, eq(schema.documents.id, schema.documentVersions.documentId))
    .innerJoin(schema.serviceRequests, eq(schema.serviceRequests.id, schema.documents.requestId))
    .leftJoin(schema.deliverables, eq(schema.deliverables.id, schema.documents.deliverableId))
    .where(eq(schema.documentVersions.id, id))
    .limit(1);

  if (!row || !canView(user, row.r) || row.v.status !== "ready") return new Response("غير موجود", { status: 404 });
  // العميل لا يرى المخرجات قبل إطلاقها
  if (user.role === "client" && row.d.category === "deliverable" && !["released", "accepted", "revision_requested"].includes(row.del?.status ?? "")) {
    return new Response("غير موجود", { status: 404 });
  }

  await audit(user.id, "file.downloaded", "document", row.d.id, { version: row.v.version });
  return Response.redirect(new URL(await downloadUrl(row.v.storageKey, row.v.originalName), _request.url), 302);
}
