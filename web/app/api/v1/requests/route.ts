import { userFromBearer } from "@/lib/auth/session";
import { err, ok } from "@/lib/api/v1";
import { requestJson } from "@/lib/api/market-json";
import { listClientRequests } from "@/lib/market/requests";

/** GET (Bearer) → طلبات العميل في السوق */
export async function GET(req: Request) {
  const user = await userFromBearer(req);
  if (!user) return err("unauthorized", "رمز الدخول غير صالح أو منتهٍ.", 401);
  const rows = await listClientRequests(user.id);
  return ok({ requests: rows.map((r) => requestJson(r.request, { serviceName: r.serviceName, serviceSlug: r.serviceSlug })) });
}
