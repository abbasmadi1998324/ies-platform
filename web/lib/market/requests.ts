import "server-only";
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/session";
import type { FormField } from "@/lib/forms/types";
import { PUBLIC_PROVIDER_STATUSES } from "./catalog";
import { providerContext } from "./provider-account";

/**
 * طبقة خدمة طلبات السوق والعروض — تستدعيها صفحات الويب والإجراءات وواجهة API.
 * الصلاحيات تُفحص هنا (لا في الواجهة فقط).
 */

export type MarketRequest = typeof schema.marketRequests.$inferSelect;
export type Proposal = typeof schema.proposals.$inferSelect;
export type RequestStatus = (typeof schema.marketRequestStatus.enumValues)[number];
export type ProposalStatus = (typeof schema.proposalStatus.enumValues)[number];

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  draft: "مسودة",
  pending_review: "بانتظار المراجعة الأولية",
  published: "منشور ويستقبل العروض",
  receiving_proposals: "يستقبل عروضاً",
  negotiating: "قيد التفاوض",
  awaiting_selection: "بانتظار اختيار مقدم الخدمة",
  awaiting_agreement: "بانتظار الاتفاق",
  awaiting_client_approval: "بانتظار موافقة العميل",
  awaiting_provider_approval: "بانتظار موافقة مقدم الخدمة",
  awaiting_payment: "بانتظار الدفع",
  paid: "مدفوع",
  in_progress: "قيد التنفيذ",
  awaiting_client_review: "بانتظار مراجعة العميل",
  revision_requested: "بانتظار تعديل",
  delivered: "تم التسليم",
  completed: "مكتمل",
  cancelled: "ملغي",
  disputed: "متنازع عليه",
};

export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  submitted: "مقدَّم",
  revision_requested: "مطلوب تعديله",
  accepted: "مقبول",
  rejected: "مرفوض",
  not_selected: "لم يُختر",
  withdrawn: "مسحوب",
};

/** حالات يستقبل فيها الطلب عروضاً جديدة أو تعديلات */
export const OPEN_STATUSES: RequestStatus[] = ["published", "receiving_proposals", "negotiating"];
/** حالات يستطيع فيها العميل قبول عرض */
export const SELECTABLE_STATUSES: RequestStatus[] = [...OPEN_STATUSES, "awaiting_selection"];
/** حالات يستطيع فيها العميل إلغاء الطلب (قبل اختيار عرض) */
export const CANCELLABLE_STATUSES: RequestStatus[] = ["draft", "pending_review", ...SELECTABLE_STATUSES];
/** حالات يمكن فيها إضافة ملفات للطلب */
export const FILE_STATUSES: RequestStatus[] = ["draft", "pending_review", ...OPEN_STATUSES];

/** أدوار الشركة التي ترى الطلبات المطابقة، والتي تقدّم العروض */
export const COMPANY_VIEW_ROLES = ["owner", "manager", "requests_officer", "project_manager"] as const;
export const COMPANY_PROPOSE_ROLES = ["owner", "manager", "requests_officer"] as const;

export const requestNumber = (n: number) => `MR-${String(n).padStart(5, "0")}`;
export const firstName = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] || "عميل";

/* ───────────── نماذج الطلب ───────────── */

export async function getRequestForm(formKey: string) {
  const db = await getDb();
  const rows = await db.select().from(schema.requestForms).where(inArray(schema.requestForms.key, [formKey, "general"]));
  const form = rows.find((r) => r.key === formKey) ?? rows.find((r) => r.key === "general");
  return form ?? { key: "general", title: "طلب خدمة هندسية", intro: "", fields: [] as FormField[], filesHint: "", updatedAt: new Date() };
}

/** عرض إجابات النموذج كأزواج (السؤال، الجواب) حسب تعريف الحقول */
export function answerRows(fields: FormField[], answers: Record<string, string | string[]>) {
  return fields
    .map((f) => {
      const v = answers[f.name];
      const text = Array.isArray(v) ? v.join("، ") : (v ?? "");
      return { label: f.label, value: text + (text && f.suffix ? ` ${f.suffix}` : "") };
    })
    .filter((r) => r.value);
}

/* ───────────── هوية مقدم الخدمة ───────────── */

export type ProviderIdentity = {
  type: "engineer" | "company";
  id: string;
  name: string;
  slug: string;
  status: string;
  accepting: boolean;
  governorate: string | null;
  remote: boolean;
  onsite: boolean;
  serviceIds: string[];
  canPropose: boolean;
  /** دور المستخدم في الشركة (للشركات فقط) */
  companyRole?: string;
  /** مقدم الخدمة يستطيع استقبال الطلبات الآن (حالته فعالة أو موثقة واستقبال الطلبات مفعّل) */
  live: boolean;
};

export async function providerIdentity(user: CurrentUser): Promise<ProviderIdentity | null> {
  const ctx = await providerContext(user);
  const db = await getDb();
  const isPublic = (s: string) => (PUBLIC_PROVIDER_STATUSES as readonly string[]).includes(s);
  if (ctx.kind === "engineer") {
    const [p] = await db.select().from(schema.engineerProfiles).where(eq(schema.engineerProfiles.userId, user.id)).limit(1);
    if (!p) return null;
    const svc = await db.select({ id: schema.engineerServices.serviceId }).from(schema.engineerServices).where(eq(schema.engineerServices.engineerId, user.id));
    return {
      type: "engineer",
      id: user.id,
      name: p.displayName,
      slug: p.slug,
      status: p.status,
      accepting: p.acceptingRequests,
      governorate: p.governorate,
      remote: p.remote,
      onsite: p.onsite,
      serviceIds: svc.map((s) => s.id),
      canPropose: true,
      live: isPublic(p.status) && p.acceptingRequests,
    };
  }
  if (ctx.kind === "company") {
    if (!(COMPANY_VIEW_ROLES as readonly string[]).includes(ctx.role)) return null;
    const [c] = await db.select().from(schema.companyProfiles).where(eq(schema.companyProfiles.id, ctx.companyId)).limit(1);
    if (!c) return null;
    const svc = await db.select({ id: schema.companyServices.serviceId }).from(schema.companyServices).where(eq(schema.companyServices.companyId, c.id));
    return {
      type: "company",
      id: c.id,
      name: c.name,
      slug: c.slug,
      status: c.status,
      accepting: c.acceptingRequests,
      governorate: c.governorate,
      remote: true,
      onsite: true,
      serviceIds: svc.map((s) => s.id),
      canPropose: (COMPANY_PROPOSE_ROLES as readonly string[]).includes(ctx.role),
      companyRole: ctx.role,
      live: isPublic(c.status) && c.acceptingRequests,
    };
  }
  return null;
}

/**
 * هل يطابق مقدم الخدمة الطلب؟ (الخدمة ضمن خدماته، الأهلية للخدمات التي تتطلب تحققاً، وطريقة التنفيذ والموقع)
 * الطلب الميداني يصل لمن يعمل ميدانياً في نفس المحافظة فقط.
 */
export function providerMatches(p: Pick<ProviderIdentity, "serviceIds" | "status" | "remote" | "onsite" | "governorate">, r: Pick<MarketRequest, "serviceId" | "deliveryMode" | "governorate">, requiresVerification: boolean) {
  if (!p.serviceIds.includes(r.serviceId)) return false;
  if (requiresVerification && p.status !== "verified") return false;
  if (r.deliveryMode === "onsite") return p.onsite && !!p.governorate && p.governorate === r.governorate;
  return p.remote;
}

/** مستخدمو مقدم الخدمة الذين يستلمون إشعاراته (المهندس نفسه، أو أعضاء الشركة المخوّلون) */
export async function providerUserIds(type: string, id: string) {
  if (type === "engineer") return [id];
  const db = await getDb();
  const rows = await db
    .select({ userId: schema.companyMembers.userId })
    .from(schema.companyMembers)
    .where(and(eq(schema.companyMembers.companyId, id), eq(schema.companyMembers.active, true), inArray(schema.companyMembers.role, [...COMPANY_PROPOSE_ROLES])));
  return rows.map((r) => r.userId);
}

/** كل مقدمي الخدمة المطابقين لطلب (لإشعارهم عند النشر) */
export async function matchingProvidersFor(r: MarketRequest) {
  const db = await getDb();
  const [svc] = await db.select({ requiresVerification: schema.services.requiresVerification }).from(schema.services).where(eq(schema.services.id, r.serviceId));
  const reqVer = !!svc?.requiresVerification;
  const E = schema.engineerProfiles;
  const engineers = await db
    .select({ id: E.userId, status: E.status, governorate: E.governorate, remote: E.remote, onsite: E.onsite })
    .from(E)
    .innerJoin(schema.engineerServices, and(eq(schema.engineerServices.engineerId, E.userId), eq(schema.engineerServices.serviceId, r.serviceId)))
    .where(and(inArray(E.status, [...PUBLIC_PROVIDER_STATUSES]), eq(E.acceptingRequests, true), ne(E.userId, r.clientId)));
  const C = schema.companyProfiles;
  const companies = await db
    .select({ id: C.id, status: C.status, governorate: C.governorate, ownerId: C.ownerId })
    .from(C)
    .innerJoin(schema.companyServices, and(eq(schema.companyServices.companyId, C.id), eq(schema.companyServices.serviceId, r.serviceId)))
    .where(and(inArray(C.status, [...PUBLIC_PROVIDER_STATUSES]), eq(C.acceptingRequests, true)));
  const out: { type: "engineer" | "company"; id: string }[] = [];
  for (const e of engineers) if (providerMatches({ ...e, serviceIds: [r.serviceId] }, r, reqVer)) out.push({ type: "engineer", id: e.id });
  for (const c of companies) if (c.ownerId !== r.clientId && providerMatches({ ...c, remote: true, onsite: true, serviceIds: [r.serviceId] }, r, reqVer)) out.push({ type: "company", id: c.id });
  return out;
}

/* ───────────── قراءة الطلبات ───────────── */

const requestColumns = {
  request: schema.marketRequests,
  serviceName: schema.services.name,
  serviceSlug: schema.services.slug,
  formKey: schema.services.formKey,
  requiresVerification: schema.services.requiresVerification,
  categorySlug: schema.serviceCategories.slug,
  categoryName: schema.serviceCategories.name,
};

type Db = Awaited<ReturnType<typeof getDb>>;

function requestQuery(db: Db) {
  return db
    .select(requestColumns)
    .from(schema.marketRequests)
    .innerJoin(schema.services, eq(schema.services.id, schema.marketRequests.serviceId))
    .innerJoin(schema.serviceCategories, eq(schema.serviceCategories.id, schema.services.categoryId))
    .$dynamic();
}

export type RequestRow = Awaited<ReturnType<typeof getRequestRow>>;

export async function getRequestRow(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await requestQuery(await getDb()).where(eq(schema.marketRequests.id, id)).limit(1);
  return row ?? null;
}

export async function listClientRequests(clientId: string) {
  return requestQuery(await getDb()).where(eq(schema.marketRequests.clientId, clientId)).orderBy(desc(schema.marketRequests.createdAt));
}

export async function requestFiles(requestId: string) {
  const db = await getDb();
  return db
    .select()
    .from(schema.marketRequestFiles)
    .where(and(eq(schema.marketRequestFiles.requestId, requestId), isNull(schema.marketRequestFiles.archivedAt)))
    .orderBy(asc(schema.marketRequestFiles.createdAt));
}

export async function requestLog(requestId: string) {
  const db = await getDb();
  return db
    .select({ log: schema.marketRequestLog, actor: schema.users.fullName })
    .from(schema.marketRequestLog)
    .leftJoin(schema.users, eq(schema.users.id, schema.marketRequestLog.actorId))
    .where(eq(schema.marketRequestLog.requestId, requestId))
    .orderBy(asc(schema.marketRequestLog.createdAt));
}

/** الطلبات المنشورة المطابقة لمقدم الخدمة (مع إشارة إن كان قد قدّم عرضاً) */
export async function listMatchingRequests(p: ProviderIdentity, userId: string) {
  if (!p.serviceIds.length) return [];
  const rows = await requestQuery(await getDb())
    .where(and(inArray(schema.marketRequests.status, OPEN_STATUSES), inArray(schema.marketRequests.serviceId, p.serviceIds), ne(schema.marketRequests.clientId, userId)))
    .orderBy(desc(schema.marketRequests.publishedAt))
    .limit(300);
  const matched = rows.filter((r) => providerMatches(p, r.request, r.requiresVerification));
  const mine = await myProposalMap(p, matched.map((r) => r.request.id));
  return matched.map((r) => ({ ...r, myProposal: mine.get(r.request.id) ?? null }));
}

async function myProposalMap(p: Pick<ProviderIdentity, "type" | "id">, requestIds: string[]) {
  if (!requestIds.length) return new Map<string, Proposal>();
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.proposals)
    .where(and(eq(schema.proposals.providerType, p.type), eq(schema.proposals.providerId, p.id), inArray(schema.proposals.requestId, requestIds)));
  return new Map(rows.map((r) => [r.requestId, r]));
}

/** عروض مقدم الخدمة مع طلباتها */
export async function listMyProposals(p: Pick<ProviderIdentity, "type" | "id">) {
  const db = await getDb();
  return db
    .select({ proposal: schema.proposals, request: schema.marketRequests, serviceName: schema.services.name })
    .from(schema.proposals)
    .innerJoin(schema.marketRequests, eq(schema.marketRequests.id, schema.proposals.requestId))
    .innerJoin(schema.services, eq(schema.services.id, schema.marketRequests.serviceId))
    .where(and(eq(schema.proposals.providerType, p.type), eq(schema.proposals.providerId, p.id)))
    .orderBy(desc(schema.proposals.updatedAt));
}

export async function getMyProposal(p: Pick<ProviderIdentity, "type" | "id">, requestId: string) {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(schema.proposals)
    .where(and(eq(schema.proposals.requestId, requestId), eq(schema.proposals.providerType, p.type), eq(schema.proposals.providerId, p.id)))
    .limit(1);
  return row ?? null;
}

/**
 * صلاحية مقدم الخدمة على الطلب: يراه إن كان حسابه مفعّلاً والطلب مطابقاً وما زال مفتوحاً، أو إن كان قد قدّم عليه عرضاً (في أي حالة).
 */
export async function providerRequestAccess(user: CurrentUser, requestId: string) {
  const p = await providerIdentity(user);
  if (!p) return null;
  // مقدم خدمة موقوف أو محظور يفقد الوصول إلى الطلبات وملفات العملاء حتى لو قدّم عرضاً سابقاً
  if (p.status === "suspended" || p.status === "banned") return null;
  const row = await getRequestRow(requestId);
  if (!row || row.request.clientId === user.id) return null;
  const proposal = await getMyProposal(p, requestId);
  const open = OPEN_STATUSES.includes(row.request.status);
  const matches = providerMatches(p, row.request, row.requiresVerification);
  // بلا عرض سابق: يجب أن يكون الحساب مفعّلاً ويستقبل الطلبات، والطلب مفتوحاً ومطابقاً
  if (!proposal && !(p.live && open && matches)) return null;
  return { provider: p, row, proposal, open, matches };
}

/**
 * طلب لم يعد متاحاً لمقدم الخدمة لكنه وصله إشعار عنه سابقاً (مثل «طلب جديد يطابق خدماتك»):
 * بدل صفحة 404 تُعرض صفحة تشرح السبب. لا تُكشف إلا لمن وصله إشعار بهذا الطلب نفسه
 * (فلا تؤكد وجود طلب لمن لم يعلم به)، ولا يُعرض إلا ما كان في الإشعار: الرقم والعنوان.
 */
export type RequestGoneReason = "cancelled" | "closed" | "not_available";
export async function providerRequestGone(user: CurrentUser, requestId: string): Promise<{ number: string; title: string; reason: RequestGoneReason } | null> {
  const p = await providerIdentity(user);
  if (!p || p.status === "suspended" || p.status === "banned") return null;
  const db = await getDb();
  const [seen] = await db
    .select({ id: schema.notifications.id })
    .from(schema.notifications)
    .where(and(eq(schema.notifications.userId, user.id), eq(schema.notifications.link, `/provider/requests/${requestId}`)))
    .limit(1);
  if (!seen) return null;
  const row = await getRequestRow(requestId);
  if (!row || row.request.clientId === user.id) return null;
  const s = row.request.status;
  const reason: RequestGoneReason = s === "cancelled" ? "cancelled" : OPEN_STATUSES.includes(s) ? "not_available" : "closed";
  return { number: requestNumber(row.request.number), title: row.request.title, reason };
}

/* ───────────── عرض العروض للعميل ───────────── */

export type ProposalView = Proposal & {
  provider: { name: string; href: string | null; verified: boolean; completed: number; place: string | null; kind: "engineer" | "company"; subtitle: string };
};

export async function proposalsForRequest(requestId: string): Promise<ProposalView[]> {
  const db = await getDb();
  const rows = await db.select().from(schema.proposals).where(eq(schema.proposals.requestId, requestId)).orderBy(asc(schema.proposals.createdAt));
  const engIds = rows.filter((r) => r.providerType === "engineer").map((r) => r.providerId);
  const coIds = rows.filter((r) => r.providerType === "company").map((r) => r.providerId);
  const engs = engIds.length
    ? await db
        .select({ id: schema.engineerProfiles.userId, name: schema.engineerProfiles.displayName, slug: schema.engineerProfiles.slug, status: schema.engineerProfiles.status, completed: schema.engineerProfiles.completedCount, gov: schema.engineerProfiles.governorate, title: schema.engineerProfiles.title })
        .from(schema.engineerProfiles)
        .where(inArray(schema.engineerProfiles.userId, engIds))
    : [];
  const cos = coIds.length
    ? await db
        .select({ id: schema.companyProfiles.id, name: schema.companyProfiles.name, slug: schema.companyProfiles.slug, status: schema.companyProfiles.status, completed: schema.companyProfiles.completedCount, gov: schema.companyProfiles.governorate })
        .from(schema.companyProfiles)
        .where(inArray(schema.companyProfiles.id, coIds))
    : [];
  const pub = (s: string) => (PUBLIC_PROVIDER_STATUSES as readonly string[]).includes(s);
  return rows.map((r) => {
    if (r.providerType === "engineer") {
      const e = engs.find((x) => x.id === r.providerId);
      return { ...r, provider: { name: e?.name ?? "مهندس", href: e && pub(e.status) ? `/engineers/${e.slug}` : null, verified: e?.status === "verified", completed: e?.completed ?? 0, place: e?.gov ?? null, kind: "engineer" as const, subtitle: e?.title || "مهندس مستقل" } };
    }
    const c = cos.find((x) => x.id === r.providerId);
    return { ...r, provider: { name: c?.name ?? "شركة", href: c && pub(c.status) ? `/companies/${c.slug}` : null, verified: c?.status === "verified", completed: c?.completed ?? 0, place: c?.gov ?? null, kind: "company" as const, subtitle: "شركة / مكتب هندسي" } };
  });
}

export async function proposalVersions(proposalId: string) {
  const db = await getDb();
  return db.select().from(schema.proposalVersions).where(eq(schema.proposalVersions.proposalId, proposalId)).orderBy(desc(schema.proposalVersions.version));
}

export async function proposalThread(proposalId: string) {
  const db = await getDb();
  return db
    .select({ msg: schema.proposalMessages, sender: schema.users.fullName })
    .from(schema.proposalMessages)
    .innerJoin(schema.users, eq(schema.users.id, schema.proposalMessages.senderId))
    .where(eq(schema.proposalMessages.proposalId, proposalId))
    .orderBy(asc(schema.proposalMessages.createdAt));
}

/** عدد العروض النشطة (غير المسحوبة) لكل طلب — يُحدَّث في market_requests.proposal_count */
export async function refreshProposalCount(requestId: string) {
  const db = await getDb();
  await db
    .update(schema.marketRequests)
    .set({ proposalCount: sql`(select count(*) from ${schema.proposals} where ${schema.proposals.requestId} = ${requestId} and ${schema.proposals.status} <> 'withdrawn')` })
    .where(eq(schema.marketRequests.id, requestId));
}

/* ───────────── الإشعارات والسجل ───────────── */

/** إشعار داخل المنصة (لا رسائل خارجية) */
export async function notifyMarket(userIds: (string | null | undefined)[], n: { type: string; title: string; body?: string; link: string }) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  if (!ids.length) return;
  const db = await getDb();
  await db.insert(schema.notifications).values(ids.map((userId) => ({ userId, type: n.type, title: n.title, body: n.body ?? null, link: n.link })));
}

export async function logRequestStatus(requestId: string, from: string | null, to: string, actorId: string | null, note?: string | null) {
  const db = await getDb();
  await db.insert(schema.marketRequestLog).values({ requestId, fromStatus: from, toStatus: to, actorId, note: note ?? null });
}
