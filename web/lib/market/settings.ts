import "server-only";
import { eq } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requestDb } from "./db";

/** إعدادات المنصة القابلة للتعديل من الإدارة (جدول platform_settings) */

export const DEFAULT_COMMISSION_BP = 1000;

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const db = await requestDb();
  const [row] = await db.select().from(schema.platformSettings).where(eq(schema.platformSettings.key, key));
  return row ? (row.value as T) : fallback;
}

/** نسبة عمولة المنصة بنقاط الأساس (1000 = 10%) */
export async function getCommissionRateBp() {
  const v = Number(await getSetting<number>("commission_rate_bp", DEFAULT_COMMISSION_BP));
  return Number.isFinite(v) && v >= 0 && v <= 10_000 ? v : DEFAULT_COMMISSION_BP;
}

export const bpToPercent = (bp: number) => `${(bp / 100).toLocaleString("ar-IQ", { maximumFractionDigits: 2 })}%`;
