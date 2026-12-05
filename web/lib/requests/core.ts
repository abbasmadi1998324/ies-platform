import "server-only";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb, schema, type Database } from "@/lib/db";
import type { RequestStatus, ServiceRequest } from "@/lib/db/schema";
import type { CurrentUser } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { canTransition, statusLabels } from "./status";
import { serviceForms, isServiceSlug } from "@/lib/services/registry";
import { getService } from "@/lib/data/services";

export class ActionError extends Error {}

/** هل يحق للمستخدم رؤية الطلب؟ */
export function canView(user: CurrentUser, req: Pick<ServiceRequest, "clientId" | "engineerId">) {
  if (user.role === "admin") return true;
  if (user.role === "engineer") return req.engineerId === user.id;
  return req.clientId === user.id;
}

export async function loadRequest(user: CurrentUser, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ActionError("الطلب غير موجود");
  const db = await getDb();
  const [req] = await db.select().from(schema.serviceRequests).where(eq(schema.serviceRequests.id, id)).limit(1);
  if (!req || !canView(user, req)) throw new ActionError("الطلب غير موجود");
  return req;
}

/** عدد الملفات الجاهزة لكل خانة مرفقات */
export async function attachmentCounts(requestId: string) {
  const db = await getDb();
  const rows = await db
    .select({ slot: schema.documents.slotKey, n: sql<number>`count(*)::int` })
    .from(schema.documents)
    .innerJoin(
      schema.documentVersions,
      and(
        eq(schema.documentVersions.documentId, schema.documents.id),
        eq(schema.documentVersions.version, schema.documents.currentVersion),
      ),
    )
    .where(
      and(
        eq(schema.documents.requestId, requestId),
        eq(schema.documents.category, "input"),
        isNull(schema.documents.deletedAt),
        eq(schema.documentVersions.status, "ready"),
      ),
    )
    .groupBy(schema.documents.slotKey);
  return Object.fromEntries(rows.map((r) => [r.slot, Number(r.n)]));
}

/** توليد رقم طلب فريد: QT-2026-00042 */
export async function nextRequestNumber(db: Database, serviceCode: string) {
  if (!isServiceSlug(serviceCode)) throw new ActionError("خدمة غير معروفة");
  const prefix = serviceForms[serviceCode].prefix;
  const year = new Date().getFullYear();
  const [row] = await db
    .insert(schema.requestCounters)
    .values({ prefix, year, lastValue: 1 })
    .onConflictDoUpdate({
      target: [schema.requestCounters.prefix, schema.requestCounters.year],
      set: { lastValue: sql`${schema.requestCounters.lastValue} + 1` },
    })
    .returning();
  return `${prefix}-${year}-${String(row.lastValue).padStart(5, "0")}`;
}

/* ───────────── الإشعارات ───────────── */

type Notice = { type: string; title: string; body?: string; requestId?: string };

export async function notify(userIds: (string | null | undefined)[], notice: Notice) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  if (!ids.length) return;
  const db = await getDb();
  await db.insert(schema.notifications).values(
    ids.map((userId) => ({
      userId,
      type: notice.type,
      title: notice.title,
      body: notice.body ?? null,
      requestId: notice.requestId ?? null,
      link: notice.requestId ? `/requests/${notice.requestId}` : null,
    })),
  );
}

export async function adminIds() {
  const db = await getDb();
  const rows = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(eq(schema.users.role, "admin"), eq(schema.users.isActive, true)));
  return rows.map((r) => r.id);
}

export function requestLabel(req: Pick<ServiceRequest, "number" | "serviceCode">) {
  return `${req.number ?? "مسودة"} — ${getService(req.serviceCode)?.title ?? ""}`;
}

/* ───────────── الانتقالات ───────────── */

type TransitionOpts = {
  message?: string;
  visibleToClient?: boolean;
  /** تجاوز فحص الدور (للانتقالات التلقائية من النظام) */
  system?: boolean;
  patch?: Partial<typeof schema.serviceRequests.$inferInsert>;
};

/** الانتقال الوحيد المسموح لتغيير حالة الطلب: يتحقق ويسجل ويشعر */
export async function transition(user: CurrentUser, req: ServiceRequest, to: RequestStatus, opts: TransitionOpts = {}) {
  if (!opts.system && !canTransition(req.status, to, user.role)) {
    throw new ActionError(`لا يمكن نقل الطلب من «${statusLabels[req.status]}» إلى «${statusLabels[to]}».`);
  }
  if (user.role === "client" && req.clientId !== user.id) throw new ActionError("غير مصرح");
  if (user.role === "engineer" && req.engineerId !== user.id) throw new ActionError("غير مصرح");

  const db = await getDb();
  const now = new Date();
  const [updated] = await db
    .update(schema.serviceRequests)
    .set({
      status: to,
      updatedAt: now,
      ...(to === "completed" ? { completedAt: now } : {}),
      ...opts.patch,
    })
    .where(and(eq(schema.serviceRequests.id, req.id), eq(schema.serviceRequests.status, req.status)))
    .returning();
  if (!updated) throw new ActionError("تغيّرت حالة الطلب للتو. حدّث الصفحة وحاول مجدداً.");

  await db.insert(schema.requestEvents).values({
    requestId: req.id,
    type: "status_changed",
    fromStatus: req.status,
    toStatus: to,
    actorId: user.id,
    message: opts.message ?? null,
    visibleToClient: opts.visibleToClient ?? true,
  });
  await audit(user.id, "request.status_changed", "service_request", req.id, { from: req.status, to });

  const label = requestLabel(updated);
  const title = `${label}: ${statusLabels[to]}`;
  const recipients: string[] = [];
  if (user.id !== updated.clientId && (opts.visibleToClient ?? true)) recipients.push(updated.clientId);
  if (updated.engineerId && user.id !== updated.engineerId && ["in_progress", "revision_requested", "cancelled", "completed"].includes(to)) {
    recipients.push(updated.engineerId);
  }
  if (user.role !== "admin" || opts.system) recipients.push(...(await adminIds()).filter((id) => id !== user.id));
  await notify(recipients, { type: `status.${to}`, title, body: opts.message, requestId: req.id });

  return updated;
}

/** إضافة حدث بدون تغيير الحالة */
export async function logEvent(
  user: CurrentUser,
  requestId: string,
  type: string,
  message: string,
  visibleToClient = true,
) {
  const db = await getDb();
  await db.insert(schema.requestEvents).values({ requestId, type, actorId: user.id, message, visibleToClient });
}

export async function usersByIds(ids: string[]) {
  if (!ids.length) return new Map<string, { fullName: string | null; phone: string; role: string }>();
  const db = await getDb();
  const rows = await db
    .select({ id: schema.users.id, fullName: schema.users.fullName, phone: schema.users.phone, role: schema.users.role })
    .from(schema.users)
    .where(inArray(schema.users.id, ids));
  return new Map(rows.map((r) => [r.id, r]));
}
