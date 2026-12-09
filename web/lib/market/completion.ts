import "server-only";
import { headers } from "next/headers";
import { and, asc, avg, count, desc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { clientIp } from "@/lib/auth/session";

/**
 * المرحلة 4 — الجزء الثالث: التسليم النهائي والإكمال والتقييمات والنزاعات واطلاع الإدارة الاستثنائي.
 */

export type Dispute = typeof schema.disputes.$inferSelect;
export type Review = typeof schema.marketReviews.$inferSelect;

export const DISPUTE_KIND_LABELS: Record<string, string> = { dispute: "نزاع", complaint: "شكوى" };
export const DISPUTE_CATEGORIES: Record<string, string> = {
  quality: "جودة العمل أو مطابقته للاتفاق",
  delay: "التأخير عن المدة المتفق عليها",
  scope: "خلاف على نطاق العمل أو المخرجات",
  conduct: "سلوك أو تواصل غير لائق",
  other: "أخرى",
};
export const DISPUTE_STATUS_LABELS: Record<Dispute["status"], string> = { open: "مفتوح", under_review: "قيد مراجعة الإدارة", resolved: "صدر القرار", withdrawn: "سحبه صاحبه" };
export const RESOLUTION_LABELS: Record<string, string> = {
  continue: "استئناف العمل من حيث توقف",
  complete: "إكمال الطلب",
  cancel: "إلغاء الطلب",
  none: "أُغلقت الشكوى",
};
export const ACTIVE_DISPUTE = ["open", "under_review"] as const;
/** حالات يجوز فيها فتح نزاع يجمّد الطلب */
export const DISPUTABLE_STATUSES = ["in_progress", "awaiting_client_review", "revision_requested"] as const;
/** صلاحية الاطلاع الاستثنائي بعد تسجيل السبب */
export const ACCESS_WINDOW_MS = 2 * 60 * 60 * 1000;
export const disputeNumber = (n: number) => `DS-${String(n).padStart(5, "0")}`;

/* ───────────── النزاعات ───────────── */

export async function disputesForRequest(requestId: string) {
  const db = await getDb();
  return db.select().from(schema.disputes).where(eq(schema.disputes.requestId, requestId)).orderBy(desc(schema.disputes.createdAt));
}

export async function getDispute(id: string) {
  const db = await getDb();
  const [d] = await db.select().from(schema.disputes).where(eq(schema.disputes.id, id)).limit(1);
  return d ?? null;
}

export async function disputeMessages(disputeIds: string[]) {
  if (!disputeIds.length) return [];
  const db = await getDb();
  return db
    .select({ m: schema.disputeMessages, author: schema.users.fullName })
    .from(schema.disputeMessages)
    .innerJoin(schema.users, eq(schema.users.id, schema.disputeMessages.authorId))
    .where(inArray(schema.disputeMessages.disputeId, disputeIds))
    .orderBy(asc(schema.disputeMessages.createdAt));
}

/** سجل اطلاع الإدارة على نزاعات طلب (يُعرض للطرفين للشفافية: من اطلع ومتى ولماذا) */
export async function accessGrants(disputeIds: string[]) {
  if (!disputeIds.length) return [];
  const db = await getDb();
  return db
    .select({ g: schema.disputeAccessLog, admin: schema.users.fullName })
    .from(schema.disputeAccessLog)
    .innerJoin(schema.users, eq(schema.users.id, schema.disputeAccessLog.adminId))
    .where(and(inArray(schema.disputeAccessLog.disputeId, disputeIds), eq(schema.disputeAccessLog.action, "grant")))
    .orderBy(desc(schema.disputeAccessLog.createdAt));
}

export async function disputeAccessLog(disputeId: string) {
  const db = await getDb();
  return db
    .select({ g: schema.disputeAccessLog, admin: schema.users.fullName })
    .from(schema.disputeAccessLog)
    .innerJoin(schema.users, eq(schema.users.id, schema.disputeAccessLog.adminId))
    .where(eq(schema.disputeAccessLog.disputeId, disputeId))
    .orderBy(desc(schema.disputeAccessLog.createdAt))
    .limit(200);
}

/** آخر تسجيل سبب اطلاع صالح لهذا الموظف على هذا النزاع (خلال النافذة) */
export async function activeGrant(disputeId: string, adminId: string) {
  const db = await getDb();
  const L = schema.disputeAccessLog;
  const [g] = await db
    .select()
    .from(L)
    .where(and(eq(L.disputeId, disputeId), eq(L.adminId, adminId), eq(L.action, "grant"), gt(L.createdAt, new Date(Date.now() - ACCESS_WINDOW_MS))))
    .orderBy(desc(L.createdAt))
    .limit(1);
  return g ?? null;
}

export async function logAccess(e: { disputeId: string; adminId: string; action: string; reason: string; refId?: string | null }) {
  const db = await getDb();
  let ip: string | null = null;
  let ua: string | null = null;
  try {
    ip = await clientIp();
    ua = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  } catch {
    // خارج سياق طلب
  }
  await db.insert(schema.disputeAccessLog).values({ disputeId: e.disputeId, adminId: e.adminId, action: e.action, reason: e.reason, refId: e.refId ?? null, ip, userAgent: ua });
}

export async function adminUserIds() {
  const db = await getDb();
  const rows = await db.select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.role, "admin"), eq(schema.users.isActive, true)));
  return rows.map((r) => r.id);
}

export async function listDisputes(status?: Dispute["status"]) {
  const db = await getDb();
  const D = schema.disputes;
  return db
    .select({ d: D, requestNumber: schema.marketRequests.number, requestTitle: schema.marketRequests.title, requestStatus: schema.marketRequests.status })
    .from(D)
    .innerJoin(schema.marketRequests, eq(schema.marketRequests.id, D.requestId))
    .where(status ? eq(D.status, status) : undefined)
    .orderBy(desc(D.createdAt))
    .limit(300);
}

/* ───────────── التقييمات ───────────── */

export async function reviewsForRequest(requestId: string) {
  const db = await getDb();
  return db.select().from(schema.marketReviews).where(eq(schema.marketReviews.requestId, requestId));
}

/** ملخص تقييمات مقدم خدمة (من العملاء فقط، على طلبات مكتملة عبر المنصة) */
export async function providerRatings(type: "engineer" | "company", id: string, limit = 5) {
  const db = await getDb();
  const R = schema.marketReviews;
  const where = and(eq(R.rateeType, type), eq(R.rateeId, id), eq(R.raterSide, "client"));
  const [{ n, a }] = await db.select({ n: count(), a: avg(R.rating) }).from(R).where(where);
  const recent = await db
    .select({ r: R, client: schema.users.fullName })
    .from(R)
    .innerJoin(schema.users, eq(schema.users.id, R.raterId))
    .where(and(where, ne(R.comment, "")))
    .orderBy(desc(R.createdAt))
    .limit(limit);
  return { count: Number(n), average: a == null ? null : Math.round(Number(a) * 10) / 10, recent };
}

/* ───────────── شروط الإكمال ───────────── */

/** موانع التسليم النهائي (قائمة فارغة = مسموح) */
export async function finalDeliveryBlockers(workspaceId: string) {
  const db = await getDb();
  const blockers: string[] = [];
  const stages = await db
    .select({ status: schema.workspaceStages.status, title: schema.workspaceStages.title })
    .from(schema.workspaceStages)
    .where(and(eq(schema.workspaceStages.workspaceId, workspaceId), ne(schema.workspaceStages.status, "superseded")));
  const notApproved = stages.filter((s) => s.status !== "approved");
  if (notApproved.length) blockers.push(`مراحل لم يعتمدها العميل بعد: ${notApproved.map((s) => s.title).join("، ")}`);
  const [{ open }] = await db
    .select({ open: count() })
    .from(schema.workspaceRequests)
    .where(and(eq(schema.workspaceRequests.workspaceId, workspaceId), eq(schema.workspaceRequests.status, "open")));
  if (Number(open) > 0) blockers.push(`طلبات توضيح أو تعديل بانتظار ردك (${open})`);
  return blockers;
}

/** يرفع عدّاد الأعمال المكتملة لمقدم الخدمة (مرة واحدة لكل إكمال) */
export async function bumpCompleted(providerType: string, providerId: string, tx?: Pick<Awaited<ReturnType<typeof getDb>>, "update">) {
  const db = tx ?? (await getDb());
  if (providerType === "engineer")
    await db.update(schema.engineerProfiles).set({ completedCount: sql`${schema.engineerProfiles.completedCount} + 1` }).where(eq(schema.engineerProfiles.userId, providerId));
  else await db.update(schema.companyProfiles).set({ completedCount: sql`${schema.companyProfiles.completedCount} + 1` }).where(eq(schema.companyProfiles.id, providerId));
}

