import { userFromBearer } from "@/lib/auth/session";
import { err, ok } from "@/lib/api/v1";
import { proposalJson, requestJson } from "@/lib/api/market-json";
import { listMatchingRequests, listMyProposals, providerIdentity } from "@/lib/market/requests";

/** GET (Bearer) → لمقدم الخدمة: الطلبات المطابقة الجديدة وعروضه */
export async function GET(req: Request) {
  const user = await userFromBearer(req);
  if (!user) return err("unauthorized", "رمز الدخول غير صالح أو منتهٍ.", 401);
  const p = await providerIdentity(user);
  if (!p) return err("forbidden", "هذا الحساب ليس حساب مقدم خدمة أو لا يملك صلاحية الطلبات.", 403);
  const [matching, mine] = await Promise.all([p.live ? listMatchingRequests(p, user.id) : Promise.resolve([]), listMyProposals(p)]);
  return ok({
    provider: { type: p.type, name: p.name, status: p.status, live: p.live, canPropose: p.canPropose },
    matching: matching.filter((r) => !r.myProposal).map((r) => requestJson(r.request, { serviceName: r.serviceName, serviceSlug: r.serviceSlug })),
    proposals: mine.map((m) => ({ ...proposalJson(m.proposal), request: { id: m.request.id, title: m.request.title, status: m.request.status, service: m.serviceName } })),
  });
}
