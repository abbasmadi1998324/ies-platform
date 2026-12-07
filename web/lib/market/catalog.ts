import "server-only";
import { and, asc, count, eq, ilike, inArray, or } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requestDb } from "./db";

/** طبقة قراءة كتالوج الخدمات — تستدعيها صفحات الويب وواجهة API (للتطبيق لاحقاً) */

export type CategoryCard = { id: string; slug: string; name: string; description: string; icon: string; serviceCount: number };
export type ServiceItem = {
  id: string;
  slug: string;
  name: string;
  description: string;
  groupName: string | null;
  deliveryModes: string[];
  providerTypes: string[];
  requiresVerification: boolean;
  notice: string | null;
};

export async function listCategories(): Promise<CategoryCard[]> {
  const db = await requestDb();
  const S = schema.services;
  const C = schema.serviceCategories;
  const rows = await db
    .select({ id: C.id, slug: C.slug, name: C.name, description: C.description, icon: C.icon, serviceCount: count(S.id) })
    .from(C)
    .leftJoin(S, and(eq(S.categoryId, C.id), eq(S.isActive, true)))
    .where(eq(C.isActive, true))
    .groupBy(C.id)
    .orderBy(asc(C.sort));
  return rows.map((r) => ({ ...r, serviceCount: Number(r.serviceCount) }));
}

export async function getCategory(slug: string) {
  const db = await requestDb();
  const [cat] = await db.select().from(schema.serviceCategories).where(and(eq(schema.serviceCategories.slug, slug), eq(schema.serviceCategories.isActive, true)));
  if (!cat) return null;
  const items = await db
    .select()
    .from(schema.services)
    .where(and(eq(schema.services.categoryId, cat.id), eq(schema.services.isActive, true)))
    .orderBy(asc(schema.services.sort));
  return { category: cat, services: items as ServiceItem[] };
}

export async function getService(slug: string) {
  const db = await requestDb();
  const [row] = await db
    .select({ service: schema.services, category: schema.serviceCategories })
    .from(schema.services)
    .innerJoin(schema.serviceCategories, eq(schema.services.categoryId, schema.serviceCategories.id))
    .where(and(eq(schema.services.slug, slug), eq(schema.services.isActive, true), eq(schema.serviceCategories.isActive, true)));
  return row ?? null;
}

export async function listSpecialties() {
  const db = await requestDb();
  return db.select().from(schema.specialties).where(eq(schema.specialties.isActive, true)).orderBy(asc(schema.specialties.sort));
}

/** حالات مقدم الخدمة التي تظهر للجمهور: بعد موافقة الإدارة فقط */
export const PUBLIC_PROVIDER_STATUSES = ["active", "verified"] as const;

/** عدد مقدمي الخدمة الفعليين لكل خدمة (مهندسون + شركات ظاهرون للجمهور) */
export async function providerCountsFor(serviceIds: string[]) {
  if (!serviceIds.length) return new Map<string, number>();
  const db = await requestDb();
  const E = schema.engineerServices;
  const P = schema.engineerProfiles;
  const CS = schema.companyServices;
  const CP = schema.companyProfiles;
  const S = schema.services;
  // الخدمات التي تتطلب أهلية تُحسب فقط لمقدمي الخدمة الموثّقين
  const eng = await db
    .select({ id: E.serviceId, n: count() })
    .from(E)
    .innerJoin(P, eq(P.userId, E.engineerId))
    .innerJoin(S, eq(S.id, E.serviceId))
    .where(and(inArray(E.serviceId, serviceIds), inArray(P.status, [...PUBLIC_PROVIDER_STATUSES]), or(eq(S.requiresVerification, false), eq(P.status, "verified"))))
    .groupBy(E.serviceId);
  const com = await db
    .select({ id: CS.serviceId, n: count() })
    .from(CS)
    .innerJoin(CP, eq(CP.id, CS.companyId))
    .innerJoin(S, eq(S.id, CS.serviceId))
    .where(and(inArray(CS.serviceId, serviceIds), inArray(CP.status, [...PUBLIC_PROVIDER_STATUSES]), or(eq(S.requiresVerification, false), eq(CP.status, "verified"))))
    .groupBy(CS.serviceId);
  const m = new Map<string, number>();
  for (const r of [...eng, ...com]) m.set(r.id, (m.get(r.id) ?? 0) + Number(r.n));
  return m;
}

/** بحث نصي في أسماء الخدمات وأوصافها */
export async function searchServices(q: string, limit = 30) {
  const db = await requestDb();
  const S = schema.services;
  const C = schema.serviceCategories;
  const pat = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
  return db
    .select({ slug: S.slug, name: S.name, category: C.slug, categoryName: C.name })
    .from(S)
    .innerJoin(C, eq(S.categoryId, C.id))
    .where(and(eq(S.isActive, true), eq(C.isActive, true), or(ilike(S.name, pat), ilike(S.description, pat), ilike(C.name, pat), ilike(S.groupName, pat))))
    .orderBy(asc(C.sort), asc(S.sort))
    .limit(limit);
}
