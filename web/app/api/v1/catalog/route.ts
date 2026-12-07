import { asc, eq, and } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { connection } from "next/server";
import { ok } from "@/lib/api/v1";

/** GET → أقسام الخدمات وخدماتها (عام، بدون مصادقة) */
export async function GET() {
  await connection(); // يُقرأ وقت الطلب لا أثناء البناء
  const db = await getDb();
  const C = schema.serviceCategories;
  const S = schema.services;
  const [cats, svcs] = await Promise.all([
    db.select({ id: C.id, slug: C.slug, name: C.name, description: C.description, icon: C.icon }).from(C).where(eq(C.isActive, true)).orderBy(asc(C.sort)),
    db
      .select({ categoryId: S.categoryId, slug: S.slug, name: S.name, group: S.groupName, deliveryModes: S.deliveryModes, providerTypes: S.providerTypes, requiresVerification: S.requiresVerification, notice: S.notice })
      .from(S)
      .innerJoin(C, and(eq(C.id, S.categoryId), eq(C.isActive, true)))
      .where(eq(S.isActive, true))
      .orderBy(asc(S.sort)),
  ]);
  return ok({
    categories: cats.map((c) => ({ slug: c.slug, name: c.name, description: c.description, icon: c.icon, services: svcs.filter((s) => s.categoryId === c.id).map(({ categoryId: _c, ...s }) => (void _c, s)) })),
  });
}
