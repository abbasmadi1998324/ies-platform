import "server-only";
import { and, count, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { clientIp } from "@/lib/auth/session";

/**
 * تحديد معدّل بسيط بعنوان IP للعمليات العامة (تقارير PDF، الإبلاغ، نقرات التقديم...).
 * يعيد استعمال جدول auth_attempts كما يفعل حساب الضيف (kind يميّز نوع العملية).
 * يعيد true إذا تجاوز الحد (ولا يسجّل المحاولة حينها).
 */
export async function overLimit(kind: string, max: number, windowMs: number): Promise<boolean> {
  if (process.env.NODE_ENV !== "production" && process.env.DEV_DISABLE_RATE_LIMIT === "true") return false;
  const ip = await clientIp().catch(() => null);
  if (!ip) return false;
  const db = await getDb();
  const [row] = await db
    .select({ n: count() })
    .from(schema.authAttempts)
    .where(and(eq(schema.authAttempts.ip, ip), eq(schema.authAttempts.kind, kind), gt(schema.authAttempts.createdAt, new Date(Date.now() - windowMs))));
  if ((row?.n ?? 0) >= max) return true;
  await db.insert(schema.authAttempts).values({ phone: "-", kind, ip });
  return false;
}
