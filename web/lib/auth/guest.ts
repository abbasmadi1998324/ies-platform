import "server-only";
import { and, count, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { clientIp, createSession, getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { ActionError } from "@/lib/requests/core";
import { audit } from "@/lib/audit";

const GUEST_LIMIT_IP = 20; // حسابات ضيف جديدة لكل IP خلال ساعة

/**
 * حساب الضيف: يسمح ببدء الطلب وحفظ المسودة ورفع الملفات قبل إدخال رقم الهاتف.
 * يُنشأ عند أول حفظ فقط، ويُربط برقم الهاتف عند إرسال الطلب أو عند الدخول.
 */
export async function getOrCreateGuest(): Promise<CurrentUser> {
  const current = await getCurrentUser();
  if (current) return current;

  const db = await getDb();
  const ip = await clientIp();
  if (ip && !(process.env.NODE_ENV !== "production" && process.env.DEV_DISABLE_RATE_LIMIT === "true")) {
    const [row] = await db
      .select({ n: count() })
      .from(schema.authAttempts)
      .where(and(eq(schema.authAttempts.ip, ip), eq(schema.authAttempts.kind, "guest"), gt(schema.authAttempts.createdAt, new Date(Date.now() - 3600_000))));
    if ((row?.n ?? 0) >= GUEST_LIMIT_IP) throw new ActionError("عدد كبير من الطلبات الجديدة من هذا الجهاز. حاول لاحقاً.");
  }
  await db.insert(schema.authAttempts).values({ phone: "guest", kind: "guest", ip });

  const [user] = await db.insert(schema.users).values({ role: "client" }).returning();
  await createSession(user.id);
  await audit(user.id, "user.guest_created", "user", user.id);
  return { id: user.id, phone: null, fullName: null, email: null, governorate: null, role: "client" };
}

/** نقل مسودات وملفات حساب الضيف إلى حساب العميل الحقيقي */
export async function mergeGuestInto(guestId: string, targetId: string) {
  if (guestId === targetId) return;
  const db = await getDb();
  const [guest] = await db.select().from(schema.users).where(eq(schema.users.id, guestId)).limit(1);
  if (!guest || guest.phone) return; // ليس حساب ضيف
  await db.update(schema.serviceRequests).set({ clientId: targetId }).where(eq(schema.serviceRequests.clientId, guestId));
  await db.update(schema.documentVersions).set({ uploadedBy: targetId }).where(eq(schema.documentVersions.uploadedBy, guestId));
  await db.update(schema.documents).set({ deletedBy: targetId }).where(eq(schema.documents.deletedBy, guestId));
  await db.update(schema.requestMessages).set({ senderId: targetId }).where(eq(schema.requestMessages.senderId, guestId));
  await db.update(schema.requestEvents).set({ actorId: targetId }).where(eq(schema.requestEvents.actorId, guestId));
  await db.update(schema.notifications).set({ userId: targetId }).where(eq(schema.notifications.userId, guestId));
  await db.update(schema.contracts).set({ ownerId: targetId }).where(eq(schema.contracts.ownerId, guestId));
  await db.update(schema.contractVersions).set({ createdBy: targetId }).where(eq(schema.contractVersions.createdBy, guestId));
  await db.update(schema.takeoffEstimates).set({ ownerId: targetId }).where(eq(schema.takeoffEstimates.ownerId, guestId));
  await db.update(schema.takeoffPlans).set({ ownerId: targetId }).where(eq(schema.takeoffPlans.ownerId, guestId));
  // طلبات السوق (المرحلة 3)
  await db.update(schema.marketRequests).set({ clientId: targetId }).where(eq(schema.marketRequests.clientId, guestId));
  await db.update(schema.marketRequestFiles).set({ uploadedBy: targetId }).where(eq(schema.marketRequestFiles.uploadedBy, guestId));
  await db.update(schema.marketRequestLog).set({ actorId: targetId }).where(eq(schema.marketRequestLog.actorId, guestId));
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, guestId));
  await db.update(schema.users).set({ isActive: false }).where(eq(schema.users.id, guestId));
  await audit(targetId, "user.guest_merged", "user", targetId, { guestId });
}
