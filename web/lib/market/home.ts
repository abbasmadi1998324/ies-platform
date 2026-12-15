import "server-only";
import { and, asc, count, desc, eq, ne } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requestDb } from "./db";

/** قراءات الصفحة الرئيسية (إعادة التصميم v2) — من الكتالوج والطلبات الحقيقية فقط */

export type ServiceOption = { slug: string; name: string; category: string };

/** كل الخدمات المفعّلة مرتبة حسب القسم — لقائمة البحث في الواجهة الأولى */
export async function listServiceOptions(): Promise<ServiceOption[]> {
  const db = await requestDb();
  const S = schema.services;
  const C = schema.serviceCategories;
  return db
    .select({ slug: S.slug, name: S.name, category: C.name })
    .from(S)
    .innerJoin(C, eq(C.id, S.categoryId))
    .where(and(eq(S.isActive, true), eq(C.isActive, true)))
    .orderBy(asc(C.sort), asc(S.sort));
}

/**
 * «الأكثر طلباً»: الخدمات الأكثر ظهوراً في طلبات العملاء المرسلة فعلاً (المسودات مستبعدة).
 * إن لم توجد طلبات بعد تُعاد قائمة فارغة ويُخفى السطر — لا أرقام أو ترتيب مصطنع.
 */
export async function popularServices(limit = 5): Promise<{ slug: string; name: string }[]> {
  const db = await requestDb();
  const S = schema.services;
  const R = schema.marketRequests;
  const n = count(R.id);
  return db
    .select({ slug: S.slug, name: S.name })
    .from(R)
    .innerJoin(S, eq(S.id, R.serviceId))
    .where(and(ne(R.status, "draft"), eq(S.isActive, true)))
    .groupBy(S.id)
    .orderBy(desc(n), asc(S.sort))
    .limit(limit);
}
