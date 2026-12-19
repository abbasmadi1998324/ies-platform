import "server-only";
import { and, asc, count, desc, eq, gt, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requestDb } from "@/lib/market/db";
import type { CurrentUser } from "@/lib/auth/session";
import { EXPERIENCE_LEVELS, JOB_TYPES, WORK_MODES, isVerifiedCompany } from "./core";

export { isVerifiedCompany };

/** قراءات قسم الوظائف (وقت الطلب فقط) */

export const PAGE_SIZE = 20;

const J = schema.jobs;
const C = schema.companyProfiles;
const S = schema.specialties;

/** الحقول المعروضة في البطاقات والصفحة */
const jobCols = {
  id: J.id,
  slug: J.slug,
  ownerId: J.ownerId,
  orgName: J.orgName,
  title: J.title,
  governorate: J.governorate,
  city: J.city,
  workMode: J.workMode,
  jobType: J.jobType,
  experience: J.experience,
  positions: J.positions,
  salaryMin: J.salaryMin,
  salaryMax: J.salaryMax,
  description: J.description,
  requirements: J.requirements,
  benefits: J.benefits,
  applyWhatsapp: J.applyWhatsapp,
  applyEmail: J.applyEmail,
  status: J.status,
  statusNote: J.statusNote,
  publishedAt: J.publishedAt,
  expiresAt: J.expiresAt,
  createdAt: J.createdAt,
  views: J.views,
  whatsappClicks: J.whatsappClicks,
  emailClicks: J.emailClicks,
  reports: J.reports,
  companyId: J.companyId,
  specialtyId: J.specialtyId,
  companySlug: C.slug,
  companyStatus: C.status,
  specialty: S.name,
};

export type JobRow = NonNullable<Awaited<ReturnType<typeof getJob>>>;


export type JobFilters = { q?: string; gov?: string; spec?: string; type?: string; exp?: string; mode?: string; page?: number };

/** يقرأ الفلاتر من رابط الصفحة بقيم مسموحة فقط */
export function parseFilters(sp: Record<string, string | string[] | undefined>): JobFilters {
  const s = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim().slice(0, 80) || undefined;
  };
  const inList = (v: string | undefined, list: readonly string[]) => (v && list.includes(v) ? v : undefined);
  return {
    q: s("q"),
    gov: s("gov"),
    spec: s("spec"),
    type: inList(s("type"), JOB_TYPES),
    exp: inList(s("exp"), EXPERIENCE_LEVELS),
    mode: inList(s("mode"), WORK_MODES),
    page: Math.max(1, Math.min(500, Math.floor(Number(s("page")) || 1))),
  };
}

const openNow = () => and(eq(J.status, "published"), gt(J.expiresAt, sql`now()`));

export async function listOpenJobs(f: JobFilters) {
  const db = await requestDb();
  const conds: (SQL | undefined)[] = [openNow()];
  if (f.q) {
    const like = `%${f.q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
    conds.push(or(ilike(J.title, like), ilike(J.orgName, like), ilike(J.description, like)));
  }
  if (f.gov) conds.push(eq(J.governorate, f.gov));
  if (f.spec) conds.push(eq(S.slug, f.spec));
  if (f.type) conds.push(eq(J.jobType, f.type));
  if (f.exp) conds.push(f.exp === "fresh" ? inArray(J.experience, ["fresh", "any"]) : eq(J.experience, f.exp));
  if (f.mode) conds.push(eq(J.workMode, f.mode));
  const where = and(...conds);
  const page = f.page ?? 1;
  const [rows, [{ n }]] = await Promise.all([
    db
      .select(jobCols)
      .from(J)
      .leftJoin(C, eq(C.id, J.companyId))
      .leftJoin(S, eq(S.id, J.specialtyId))
      .where(where)
      .orderBy(desc(J.publishedAt))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ n: count() }).from(J).leftJoin(S, eq(S.id, J.specialtyId)).where(where),
  ]);
  return { rows, total: Number(n) };
}

/** أرقام أعلى الصفحة: الوظائف المفتوحة والجهات المعلنة */
export async function openStats() {
  const db = await requestDb();
  const [r] = await db.select({ jobs: count(), orgs: sql<number>`count(distinct ${J.orgName})` }).from(J).where(openNow());
  return { jobs: Number(r?.jobs ?? 0), orgs: Number(r?.orgs ?? 0) };
}

export async function getJob(slug: string) {
  const db = await requestDb();
  const [row] = await db.select(jobCols).from(J).leftJoin(C, eq(C.id, J.companyId)).leftJoin(S, eq(S.id, J.specialtyId)).where(eq(J.slug, slug)).limit(1);
  return row ?? null;
}

/** وظائف مشابهة: نفس التخصص أو المحافظة */
export async function similarJobs(j: { id: string; specialtyId: string | null; governorate: string }, limit = 4) {
  const db = await requestDb();
  const near = j.specialtyId ? or(eq(J.specialtyId, j.specialtyId), eq(J.governorate, j.governorate)) : eq(J.governorate, j.governorate);
  return db
    .select(jobCols)
    .from(J)
    .leftJoin(C, eq(C.id, J.companyId))
    .leftJoin(S, eq(S.id, J.specialtyId))
    .where(and(openNow(), near, sql`${J.id} <> ${j.id}`))
    .orderBy(desc(J.publishedAt))
    .limit(limit);
}

export async function myJobs(userId: string) {
  const db = await requestDb();
  return db.select(jobCols).from(J).leftJoin(C, eq(C.id, J.companyId)).leftJoin(S, eq(S.id, J.specialtyId)).where(eq(J.ownerId, userId)).orderBy(desc(J.createdAt));
}

export async function adminJobs(tab: "pending" | "reported" | "published" | "all") {
  const db = await requestDb();
  const where = tab === "pending" ? eq(J.status, "pending") : tab === "reported" ? gt(J.reports, 0) : tab === "published" ? eq(J.status, "published") : undefined;
  return db
    .select({ ...jobCols, ownerPhone: schema.users.phone, ownerName: schema.users.fullName })
    .from(J)
    .leftJoin(C, eq(C.id, J.companyId))
    .leftJoin(S, eq(S.id, J.specialtyId))
    .leftJoin(schema.users, eq(schema.users.id, J.ownerId))
    .where(where)
    .orderBy(tab === "reported" ? desc(J.reports) : desc(J.createdAt))
    .limit(200);
}

export async function adminJobCounts() {
  const db = await requestDb();
  const [r] = await db
    .select({
      pending: sql<number>`count(*) filter (where ${J.status} = 'pending')`,
      reported: sql<number>`count(*) filter (where ${J.reports} > 0 and ${J.status} = 'published')`,
    })
    .from(J);
  return { pending: Number(r?.pending ?? 0), reported: Number(r?.reported ?? 0) };
}

export async function jobReportsFor(jobIds: string[]) {
  if (!jobIds.length) return [];
  const db = await requestDb();
  return db.select().from(schema.jobReports).where(inArray(schema.jobReports.jobId, jobIds)).orderBy(desc(schema.jobReports.createdAt));
}

/** شركات المستخدم في السوق (مالك أو مدير) — لربط الإعلان بها؛ الموثّقة تُنشر إعلاناتها مباشرة */
export async function postingCompanies(userId: string) {
  const db = await requestDb();
  const rows = await db
    .select({ id: C.id, name: C.name, status: C.status })
    .from(C)
    .leftJoin(schema.companyMembers, and(eq(schema.companyMembers.companyId, C.id), eq(schema.companyMembers.userId, userId), eq(schema.companyMembers.active, true)))
    .where(or(eq(C.ownerId, userId), inArray(schema.companyMembers.role, ["owner", "manager"])))
    .orderBy(asc(C.name));
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true))).map((r) => ({ ...r, verified: isVerifiedCompany(r.status) }));
}

export async function activeSpecialties() {
  const db = await requestDb();
  return db.select({ id: S.id, slug: S.slug, name: S.name }).from(S).where(eq(S.isActive, true)).orderBy(asc(S.sort), asc(S.name));
}

/** هل يملك المستخدم صلاحية تعديل الإعلان؟ */
export const canManage = (user: Pick<CurrentUser, "id" | "role"> | null, job: { ownerId: string }) => !!user && (user.role === "admin" || user.id === job.ownerId);
