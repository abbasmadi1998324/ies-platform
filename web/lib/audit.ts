import "server-only";
import { getDb, schema } from "@/lib/db";
import { clientIp } from "@/lib/auth/session";

/** تسجيل عملية في سجل العمليات (إضافة فقط) */
export async function audit(
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  data?: Record<string, unknown>,
) {
  const db = await getDb();
  await db.insert(schema.auditLogs).values({
    actorId,
    action,
    entityType,
    entityId,
    data: data ?? null,
    ip: await clientIp().catch(() => null),
  });
}
