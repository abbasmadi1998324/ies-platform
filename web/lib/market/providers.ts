import "server-only";
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requestDb } from "./db";
import { PUBLIC_PROVIDER_STATUSES } from "./catalog";
import { providerRatings } from "./completion";

/**
 * قراءة الملفات المهنية العامة. لا تُعاد هنا أي بيانات خاصة (الهاتف الشخصي، البريد، وثائق التحقق).
 * الترتيب: الموثّق أولاً، ثم الأكثر أعمالاً مكتملة، ثم الأحدث — لا ترتيب مدفوع.
 */

const E = schema.engineerProfiles;
const C = schema.companyProfiles;
const like = (q: string) => `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

export type EngineerFilters = { q?: string; specialty?: string; service?: string; governorate?: string; mode?: "remote" | "onsite"; verified?: boolean; limit?: number };

export async function searchEngineers(f: EngineerFilters = {}) {
  const db = await requestDb();
  const where: SQL[] = [inArray(E.status, [...PUBLIC_PROVIDER_STATUSES])];
  if (f.q) where.push(or(ilike(E.displayName, like(f.q)), ilike(E.title, like(f.q)), ilike(E.bio, like(f.q)))!);
  if (f.governorate) where.push(eq(E.governorate, f.governorate));
  if (f.mode === "remote") where.push(eq(E.remote, true));
  if (f.mode === "onsite") where.push(eq(E.onsite, true));
  if (f.verified) where.push(eq(E.status, "verified"));
  if (f.specialty) where.push(eq(schema.specialties.slug, f.specialty));
  if (f.service)
    where.push(
      sql`exists (select 1 from ${schema.engineerServices} es join ${schema.services} s on s.id = es.service_id where es.engineer_id = ${E.userId} and s.slug = ${f.service} and (not s.requires_verification or ${E.status} = 'verified'))`,
    );
  const rows = await db
    .select({
      slug: E.slug,
      name: E.displayName,
      title: E.title,
      governorate: E.governorate,
      city: E.city,
      status: E.status,
      completed: E.completedCount,
      remote: E.remote,
      onsite: E.onsite,
      specialty: schema.specialties.name,
    })
    .from(E)
    .leftJoin(schema.specialties, eq(schema.specialties.id, E.specialtyId))
    .where(and(...where))
    .orderBy(sql`case when ${E.status} = 'verified' then 0 else 1 end`, desc(E.completedCount), desc(E.createdAt))
    .limit(f.limit ?? 60);
  return rows;
}

export async function getEngineer(slug: string) {
  const db = await requestDb();
  const [p] = await db
    .select({ profile: E, specialty: schema.specialties.name })
    .from(E)
    .leftJoin(schema.specialties, eq(schema.specialties.id, E.specialtyId))
    .where(and(eq(E.slug, slug), inArray(E.status, [...PUBLIC_PROVIDER_STATUSES])));
  if (!p) return null;
  const svc = await db
    .select({ slug: schema.services.slug, name: schema.services.name, category: schema.serviceCategories.slug, priceFrom: schema.engineerServices.priceFrom })
    .from(schema.engineerServices)
    .innerJoin(schema.services, eq(schema.services.id, schema.engineerServices.serviceId))
    .innerJoin(schema.serviceCategories, eq(schema.serviceCategories.id, schema.services.categoryId))
    .where(and(eq(schema.engineerServices.engineerId, p.profile.userId), eq(schema.services.isActive, true), p.profile.status === "verified" ? undefined : eq(schema.services.requiresVerification, false)))
    .orderBy(asc(schema.serviceCategories.sort), asc(schema.services.sort));
  // حقول عامة فقط
  const { userId: _u, statusNote: _n, avatarKey: _a, ...pub } = p.profile;
  void _u;
  void _n;
  void _a;
  // التقييمات: من عملاء طلبات اكتملت عبر المنصة فقط
  const ratings = await providerRatings("engineer", p.profile.userId);
  return { profile: pub, specialty: p.specialty, services: svc, ratings };
}

export type CompanyFilters = { q?: string; specialty?: string; service?: string; governorate?: string; kind?: string; verified?: boolean; limit?: number };

export async function searchCompanies(f: CompanyFilters = {}) {
  const db = await requestDb();
  const where: SQL[] = [inArray(C.status, [...PUBLIC_PROVIDER_STATUSES])];
  if (f.q) where.push(or(ilike(C.name, like(f.q)), ilike(C.description, like(f.q)))!);
  if (f.governorate) where.push(eq(C.governorate, f.governorate));
  if (f.kind) where.push(eq(C.kind, f.kind));
  if (f.verified) where.push(eq(C.status, "verified"));
  if (f.specialty) where.push(sql`exists (select 1 from ${schema.specialties} sp where sp.slug = ${f.specialty} and sp.id = any(${C.specialtyIds}))`);
  if (f.service)
    where.push(sql`exists (select 1 from ${schema.companyServices} cs join ${schema.services} s on s.id = cs.service_id where cs.company_id = ${C.id} and s.slug = ${f.service} and (not s.requires_verification or ${C.status} = 'verified'))`);
  return db
    .select({ slug: C.slug, name: C.name, kind: C.kind, governorate: C.governorate, city: C.city, status: C.status, completed: C.completedCount, description: C.description })
    .from(C)
    .where(and(...where))
    .orderBy(sql`case when ${C.status} = 'verified' then 0 else 1 end`, desc(C.completedCount), desc(C.createdAt))
    .limit(f.limit ?? 60);
}

export async function getCompany(slug: string) {
  const db = await requestDb();
  const [c] = await db.select().from(C).where(and(eq(C.slug, slug), inArray(C.status, [...PUBLIC_PROVIDER_STATUSES])));
  if (!c) return null;
  const svc = await db
    .select({ slug: schema.services.slug, name: schema.services.name, category: schema.serviceCategories.slug })
    .from(schema.companyServices)
    .innerJoin(schema.services, eq(schema.services.id, schema.companyServices.serviceId))
    .innerJoin(schema.serviceCategories, eq(schema.serviceCategories.id, schema.services.categoryId))
    .where(and(eq(schema.companyServices.companyId, c.id), eq(schema.services.isActive, true), c.status === "verified" ? undefined : eq(schema.services.requiresVerification, false)))
    .orderBy(asc(schema.serviceCategories.sort), asc(schema.services.sort));
  const team = await db
    .select({ name: schema.users.fullName, title: schema.companyMembers.publicTitle })
    .from(schema.companyMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.companyMembers.userId))
    .where(and(eq(schema.companyMembers.companyId, c.id), eq(schema.companyMembers.isPublic, true), eq(schema.companyMembers.active, true)));
  const specialties = c.specialtyIds.length ? await db.select({ name: schema.specialties.name }).from(schema.specialties).where(inArray(schema.specialties.id, c.specialtyIds)) : [];
  const { ownerId: _o, statusNote: _n, ...pub } = c;
  void _o;
  void _n;
  const ratings = await providerRatings("company", c.id);
  return { company: pub, services: svc, team, specialties: specialties.map((s) => s.name), ratings };
}

export const COMPANY_KINDS: Record<string, string> = { office: "مكتب هندسي", company: "شركة هندسية", contractor: "شركة مقاولات" };
