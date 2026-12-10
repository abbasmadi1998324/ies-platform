import "server-only";
import { REVIEW_STARTED } from "./design-stages";
import { and, asc, desc, eq, ilike, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import type { RequestStatus } from "@/lib/db/schema";
import { getDb, schema } from "@/lib/db";

/** ملفات الطلب (آخر إصدار جاهز لكل مستند) */
export async function requestFiles(requestId: string) {
  const db = await getDb();
  return db
    .select({
      documentId: schema.documents.id,
      slotKey: schema.documents.slotKey,
      category: schema.documents.category,
      deliverableId: schema.documents.deliverableId,
      versionId: schema.documentVersions.id,
      name: schema.documentVersions.originalName,
      size: schema.documentVersions.sizeBytes,
      uploadedAt: schema.documentVersions.uploadedAt,
      uploadedBy: schema.documentVersions.uploadedBy,
    })
    .from(schema.documents)
    .innerJoin(
      schema.documentVersions,
      and(eq(schema.documentVersions.documentId, schema.documents.id), eq(schema.documentVersions.version, schema.documents.currentVersion)),
    )
    .where(and(eq(schema.documents.requestId, requestId), isNull(schema.documents.deletedAt), eq(schema.documentVersions.status, "ready")))
    .orderBy(asc(schema.documentVersions.uploadedAt));
}

export async function requestTimeline(requestId: string, includeInternal: boolean) {
  const db = await getDb();
  const rows = await db
    .select({ e: schema.requestEvents, actor: schema.users.fullName, role: schema.users.role })
    .from(schema.requestEvents)
    .leftJoin(schema.users, eq(schema.users.id, schema.requestEvents.actorId))
    .where(eq(schema.requestEvents.requestId, requestId))
    .orderBy(desc(schema.requestEvents.createdAt));
  return rows.filter((r) => includeInternal || r.e.visibleToClient);
}

export async function requestMessages(requestId: string, includeInternal: boolean) {
  const db = await getDb();
  const rows = await db
    .select({ m: schema.requestMessages, sender: schema.users.fullName, role: schema.users.role })
    .from(schema.requestMessages)
    .innerJoin(schema.users, eq(schema.users.id, schema.requestMessages.senderId))
    .where(eq(schema.requestMessages.requestId, requestId))
    .orderBy(asc(schema.requestMessages.createdAt));
  return rows.filter((r) => includeInternal || r.m.visibility === "client");
}

export async function requestQuotes(requestId: string) {
  const db = await getDb();
  return db.select().from(schema.quotes).where(eq(schema.quotes.requestId, requestId)).orderBy(desc(schema.quotes.createdAt));
}

export async function requestDeliverables(requestId: string) {
  const db = await getDb();
  return db.select().from(schema.deliverables).where(eq(schema.deliverables.requestId, requestId)).orderBy(desc(schema.deliverables.version));
}

export async function quantityItemsOf(requestId: string) {
  const db = await getDb();
  return db.select().from(schema.quantityItems).where(eq(schema.quantityItems.requestId, requestId)).orderBy(asc(schema.quantityItems.sortOrder));
}

export async function reviewCommentsOf(requestId: string) {
  const db = await getDb();
  return db.select().from(schema.reviewComments).where(eq(schema.reviewComments.requestId, requestId)).orderBy(asc(schema.reviewComments.commentNo));
}

export async function engineersList() {
  const db = await getDb();
  return db
    .select({ id: schema.users.id, fullName: schema.users.fullName, phone: schema.users.phone })
    .from(schema.users)
    .where(and(eq(schema.users.role, "engineer"), eq(schema.users.isActive, true)))
    .orderBy(asc(schema.users.fullName));
}

export type RequestFilter = {
  clientId?: string;
  engineerId?: string;
  statuses?: RequestStatus[];
  service?: string;
  q?: string;
  includeDrafts?: boolean;
  limit?: number;
};

/** قائمة الطلبات مع اسم العميل — للوحات التحكم */
export async function listRequests(f: RequestFilter) {
  const db = await getDb();
  const conds: SQL[] = [];
  if (f.clientId) conds.push(eq(schema.serviceRequests.clientId, f.clientId));
  if (f.engineerId) conds.push(eq(schema.serviceRequests.engineerId, f.engineerId));
  if (f.statuses?.length) conds.push(inArray(schema.serviceRequests.status, f.statuses));
  if (!f.includeDrafts) conds.push(ne(schema.serviceRequests.status, "draft"));
  if (f.service) conds.push(eq(schema.serviceRequests.serviceCode, f.service));
  if (f.q) {
    const like = `%${f.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    conds.push(or(ilike(schema.serviceRequests.number, like), ilike(schema.serviceRequests.title, like), ilike(schema.users.fullName, like), ilike(schema.users.phone, like))!);
  }
  return db
    .select({
      id: schema.serviceRequests.id,
      number: schema.serviceRequests.number,
      serviceCode: schema.serviceRequests.serviceCode,
      status: schema.serviceRequests.status,
      title: schema.serviceRequests.title,
      governorate: schema.serviceRequests.governorate,
      dueDate: schema.serviceRequests.dueDate,
      submittedAt: schema.serviceRequests.submittedAt,
      updatedAt: schema.serviceRequests.updatedAt,
      clientName: schema.users.fullName,
      /** لمراحل طلب التصميم: هل بدأ فريق المنصة مراجعة الطلب */
      reviewStarted: sql<boolean>`exists (select 1 from request_events e where e.request_id = ${schema.serviceRequests.id} and e.type = ${REVIEW_STARTED})`,
    })
    .from(schema.serviceRequests)
    .innerJoin(schema.users, eq(schema.users.id, schema.serviceRequests.clientId))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(schema.serviceRequests.updatedAt))
    .limit(f.limit ?? 200);
}

export type RequestRow = Awaited<ReturnType<typeof listRequests>>[number];

/** عدد الطلبات حسب الحالة */
export async function statusCounts() {
  const db = await getDb();
  const rows = await db
    .select({ status: schema.serviceRequests.status, count: sql<number>`count(*)::int` })
    .from(schema.serviceRequests)
    .groupBy(schema.serviceRequests.status);
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.count)])) as Partial<Record<RequestStatus, number>>;
}

/** عدد طلبات المستخدم في المسار السابق (فريق المنصة) بما فيها المسودات — لإظهار قسم «الطلبات السابقة» لأصحابها فقط */
export async function legacyRequestCount(clientId: string) {
  const db = await getDb();
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.serviceRequests).where(eq(schema.serviceRequests.clientId, clientId));
  return r?.n ?? 0;
}
