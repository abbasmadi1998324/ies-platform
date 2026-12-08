import { userFromBearer } from "@/lib/auth/session";
import { err, ok } from "@/lib/api/v1";
import { proposalJson, requestJson } from "@/lib/api/market-json";
import { getRequestRow, proposalsForRequest, requestFiles } from "@/lib/market/requests";

/** GET (Bearer) → تفاصيل طلب العميل مع العروض (العروض المسحوبة لا تظهر) */
export async function GET(req: Request, ctx: RouteContext<"/api/v1/requests/[id]">) {
  const user = await userFromBearer(req);
  if (!user) return err("unauthorized", "رمز الدخول غير صالح أو منتهٍ.", 401);
  const { id } = await ctx.params;
  const row = await getRequestRow(id);
  if (!row || row.request.clientId !== user.id) return err("not_found", "الطلب غير موجود.", 404);
  const [proposals, files] = await Promise.all([proposalsForRequest(id), requestFiles(id)]);
  return ok({
    request: requestJson(row.request, { serviceName: row.serviceName, serviceSlug: row.serviceSlug }),
    proposals: proposals.filter((p) => p.status !== "withdrawn").map(proposalJson),
    files: files.map((f) => ({ id: f.id, name: f.fileName, size: f.size, mime: f.mime })),
  });
}
