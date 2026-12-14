import "server-only";
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requestDb } from "./db";
import { PUBLIC_PROVIDER_STATUSES } from "./catalog";
import { providerRatings } from "./completion";

/**
 * قراءة الملفات المهنية العامة. لا تُعاد هنا أي بيانات خاصة (الهاتف الشخصي، البريد، العنوان التفصيلي،
 * وثائق التحقق، ملاحظات الإدارة، مفاتيح الملفات). كل دالة عامة تختار حقولها بقائمة صريحة (لا select كامل)،
 * فإضافة عمود جديد إلى الجدول لا تكشفه تلقائياً.
 * الترتيب: الموثّق أولاً، ثم الأكثر أعمالاً مكتملة، ثم الأحدث — لا ترتيب مدفوع.
 */

const E = schema.engineerProfiles;
const C = schema.companyProfiles;
const R = schema.marketReviews;
const like = (q: string) => `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;

/* ───────────── مؤشرات عامة مشتركة ───────────── */

/** الحد الأدنى لعدد التقييمات ليُحتسب مقدم الخدمة في فلتر «تقييم 4 فأكثر» (تقييم واحد لا يكفي للحكم) */
export const MIN_RATINGS_FOR_FILTER = 3;
export const RATING_FILTER_MIN = 4;

/** نطاقات الخبرة: سنوات الخبرة للمهندس، والسنوات منذ التأسيس للشركة */
export const EXPERIENCE_RANGES = [
  { value: "lt5", label: "أقل من 5 سنوات" },
  { value: "5to10", label: "5 إلى 10 سنوات" },
  { value: "gt10", label: "أكثر من 10 سنوات" },
] as const;
export type ExperienceRange = (typeof EXPERIENCE_RANGES)[number]["value"];
export const parseExperience = (v?: string) => EXPERIENCE_RANGES.find((r) => r.value === v)?.value;

function experienceWhere(years: SQL, range: ExperienceRange): SQL {
  if (range === "lt5") return sql`${years} < 5`;
  if (range === "5to10") return sql`${years} between 5 and 10`;
  return sql`${years} > 10`;
}

/**
 * مرجع مؤهَّل صريح لمعرّف مقدم الخدمة داخل الاستعلامات الفرعية: في select من جدول واحد يكتب Drizzle العمود
 * بلا اسم الجدول ("id")، فيُفهم داخل الاستعلام الفرعي على أنه عمود جدول التقييمات نفسه.
 */
const ENG_ID = sql.raw(`"engineer_profiles"."user_id"`);
const COM_ID = sql.raw(`"company_profiles"."id"`);

/** التقييمات من العملاء فقط (كما في الملف العام): العدد والمتوسط مقرّباً لمنزلة واحدة */
const ratingCount = (type: "engineer" | "company", id: SQL) =>
  sql<number>`(select count(*)::int from ${R} rv where rv.ratee_type = ${type} and rv.ratee_id = ${id} and rv.rater_side = 'client')`;
const ratingAvg = (type: "engineer" | "company", id: SQL) =>
  sql<string | null>`(select round(avg(rv.rating)::numeric, 1) from ${R} rv where rv.ratee_type = ${type} and rv.ratee_id = ${id} and rv.rater_side = 'client')`;
const ratingOf = (count: number | string | null, avg: string | number | null) => {
  const n = Number(count ?? 0);
  return n > 0 && avg != null ? { count: n, average: Number(avg) } : null;
};

/** سنوات منذ التأسيس (بالسنة الحالية في القاعدة) */
const companyYears = sql`(extract(year from now())::int - ${C.foundedYear})`;

/** روابط مهنية آمنة للعرض: http/https فقط، بعنوان قصير */
function publicLinks(links: { label: string; url: string }[] | null | undefined) {
  return (links ?? [])
    .filter((l) => typeof l?.url === "string" && /^https?:\/\/[^\s]+$/i.test(l.url.trim()))
    .slice(0, 6)
    .map((l) => ({ label: (l.label || "").trim().slice(0, 40) || new URL(l.url.trim()).hostname, url: l.url.trim() }));
}

/** آراء العملاء بصيغة عامة: الاسم الأول فقط، بلا معرّفات الطلب أو المقيِّم */
async function publicRatings(type: "engineer" | "company", id: string) {
  const r = await providerRatings(type, id);
  return {
    count: r.count,
    average: r.average,
    recent: r.recent.map(({ r: x, client }) => ({ id: x.id, rating: x.rating, comment: x.comment, createdAt: x.createdAt, author: client?.trim().split(/\s+/)[0] || "عميل" })),
  };
}

/* ───────────── المهندسون ───────────── */

export type EngineerFilters = {
  q?: string;
  specialty?: string;
  service?: string;
  governorate?: string;
  mode?: "remote" | "onsite";
  verified?: boolean;
  /** نطاق سنوات الخبرة */
  experience?: ExperienceRange;
  /** يستقبل الطلبات الآن */
  accepting?: boolean;
  /** تقييم 4 فأكثر من MIN_RATINGS_FOR_FILTER تقييمات على الأقل */
  rated?: boolean;
  limit?: number;
};

function engineerWhere(f: EngineerFilters): SQL[] {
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
  if (f.experience) where.push(experienceWhere(sql`${E.yearsExperience}`, f.experience));
  if (f.accepting) where.push(eq(E.acceptingRequests, true));
  if (f.rated) where.push(sql`${ratingCount("engineer", ENG_ID)} >= ${MIN_RATINGS_FOR_FILTER} and ${ratingAvg("engineer", ENG_ID)} >= ${RATING_FILTER_MIN}`);
  return where;
}

export async function searchEngineers(f: EngineerFilters = {}) {
  const db = await requestDb();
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
      yearsExperience: E.yearsExperience,
      accepting: E.acceptingRequests,
      createdAt: E.createdAt,
      ratingCount: ratingCount("engineer", ENG_ID),
      ratingAvg: ratingAvg("engineer", ENG_ID),
    })
    .from(E)
    .leftJoin(schema.specialties, eq(schema.specialties.id, E.specialtyId))
    .where(and(...engineerWhere(f)))
    .orderBy(sql`case when ${E.status} = 'verified' then 0 else 1 end`, desc(E.completedCount), desc(E.createdAt))
    .limit(f.limit ?? 60);
  return rows.map(({ ratingCount: n, ratingAvg: a, ...r }) => ({ ...r, rating: ratingOf(n, a) }));
}

export async function getEngineer(slug: string) {
  const db = await requestDb();
  const [p] = await db
    .select({
      // معرّف داخلي لقراءة الخدمات والتقييمات فقط — لا يُعاد
      id: E.userId,
      // الحقول العامة (قائمة صريحة)
      slug: E.slug,
      displayName: E.displayName,
      title: E.title,
      subSpecialties: E.subSpecialties,
      governorate: E.governorate,
      city: E.city,
      remote: E.remote,
      onsite: E.onsite,
      bio: E.bio,
      degree: E.degree,
      university: E.university,
      graduationYear: E.graduationYear,
      yearsExperience: E.yearsExperience,
      certificates: E.certificates,
      languages: E.languages,
      software: E.software,
      pricingNote: E.pricingNote,
      availability: E.availability,
      links: E.links,
      acceptingRequests: E.acceptingRequests,
      status: E.status,
      verifiedAt: E.verifiedAt,
      completedCount: E.completedCount,
      createdAt: E.createdAt,
      specialty: schema.specialties.name,
    })
    .from(E)
    .leftJoin(schema.specialties, eq(schema.specialties.id, E.specialtyId))
    .where(and(eq(E.slug, slug), inArray(E.status, [...PUBLIC_PROVIDER_STATUSES])));
  if (!p) return null;
  const svc = await db
    .select({ slug: schema.services.slug, name: schema.services.name, category: schema.serviceCategories.slug, categoryName: schema.serviceCategories.name, priceFrom: schema.engineerServices.priceFrom })
    .from(schema.engineerServices)
    .innerJoin(schema.services, eq(schema.services.id, schema.engineerServices.serviceId))
    .innerJoin(schema.serviceCategories, eq(schema.serviceCategories.id, schema.services.categoryId))
    .where(and(eq(schema.engineerServices.engineerId, p.id), eq(schema.services.isActive, true), p.status === "verified" ? undefined : eq(schema.services.requiresVerification, false)))
    .orderBy(asc(schema.serviceCategories.sort), asc(schema.services.sort));
  // التقييمات: من عملاء طلبات اكتملت عبر المنصة فقط
  const ratings = await publicRatings("engineer", p.id);
  const { id: _id, specialty, links, ...profile } = p;
  void _id;
  return { profile: { ...profile, links: publicLinks(links) }, specialty, services: svc, ratings };
}

/* ───────────── الشركات والمكاتب ───────────── */

export type CompanyFilters = {
  q?: string;
  specialty?: string;
  service?: string;
  governorate?: string;
  kind?: string;
  verified?: boolean;
  /** نطاق السنوات منذ التأسيس */
  experience?: ExperienceRange;
  accepting?: boolean;
  rated?: boolean;
  limit?: number;
};

function companyWhere(f: CompanyFilters): SQL[] {
  const where: SQL[] = [inArray(C.status, [...PUBLIC_PROVIDER_STATUSES])];
  if (f.q) where.push(or(ilike(C.name, like(f.q)), ilike(C.description, like(f.q)))!);
  if (f.governorate) where.push(eq(C.governorate, f.governorate));
  if (f.kind) where.push(eq(C.kind, f.kind));
  if (f.verified) where.push(eq(C.status, "verified"));
  if (f.specialty) where.push(sql`exists (select 1 from ${schema.specialties} sp where sp.slug = ${f.specialty} and sp.id = any(${C.specialtyIds}))`);
  if (f.service)
    where.push(sql`exists (select 1 from ${schema.companyServices} cs join ${schema.services} s on s.id = cs.service_id where cs.company_id = ${C.id} and s.slug = ${f.service} and (not s.requires_verification or ${C.status} = 'verified'))`);
  if (f.experience) where.push(experienceWhere(companyYears, f.experience));
  if (f.accepting) where.push(eq(C.acceptingRequests, true));
  if (f.rated) where.push(sql`${ratingCount("company", COM_ID)} >= ${MIN_RATINGS_FOR_FILTER} and ${ratingAvg("company", COM_ID)} >= ${RATING_FILTER_MIN}`);
  return where;
}

export async function searchCompanies(f: CompanyFilters = {}) {
  const db = await requestDb();
  const rows = await db
    .select({
      slug: C.slug,
      name: C.name,
      kind: C.kind,
      governorate: C.governorate,
      city: C.city,
      status: C.status,
      completed: C.completedCount,
      description: C.description,
      foundedYear: C.foundedYear,
      accepting: C.acceptingRequests,
      createdAt: C.createdAt,
      ratingCount: ratingCount("company", COM_ID),
      ratingAvg: ratingAvg("company", COM_ID),
    })
    .from(C)
    .where(and(...companyWhere(f)))
    .orderBy(sql`case when ${C.status} = 'verified' then 0 else 1 end`, desc(C.completedCount), desc(C.createdAt))
    .limit(f.limit ?? 60);
  return rows.map(({ ratingCount: n, ratingAvg: a, ...r }) => ({ ...r, rating: ratingOf(n, a) }));
}

export async function getCompany(slug: string) {
  const db = await requestDb();
  const [c] = await db
    .select({
      // معرّف داخلي وقائمة التخصصات لقراءة البيانات المرتبطة فقط — لا يُعادان
      id: C.id,
      specialtyIds: C.specialtyIds,
      // الحقول العامة (قائمة صريحة). مستبعد عمداً: العنوان التفصيلي، هاتف وبريد التواصل، المالك، ملاحظة الإدارة، مفاتيح الشعار والغلاف
      slug: C.slug,
      name: C.name,
      kind: C.kind,
      description: C.description,
      foundedYear: C.foundedYear,
      governorate: C.governorate,
      city: C.city,
      staffCount: C.staffCount,
      acceptingRequests: C.acceptingRequests,
      status: C.status,
      verifiedAt: C.verifiedAt,
      completedCount: C.completedCount,
      createdAt: C.createdAt,
    })
    .from(C)
    .where(and(eq(C.slug, slug), inArray(C.status, [...PUBLIC_PROVIDER_STATUSES])));
  if (!c) return null;
  const svc = await db
    .select({ slug: schema.services.slug, name: schema.services.name, category: schema.serviceCategories.slug, categoryName: schema.serviceCategories.name })
    .from(schema.companyServices)
    .innerJoin(schema.services, eq(schema.services.id, schema.companyServices.serviceId))
    .innerJoin(schema.serviceCategories, eq(schema.serviceCategories.id, schema.services.categoryId))
    .where(and(eq(schema.companyServices.companyId, c.id), eq(schema.services.isActive, true), c.status === "verified" ? undefined : eq(schema.services.requiresVerification, false)))
    .orderBy(asc(schema.serviceCategories.sort), asc(schema.services.sort));
  // الفريق: من اختار الظهور العام فقط — الاسم والمسمى العام
  const team = await db
    .select({ name: schema.users.fullName, title: schema.companyMembers.publicTitle })
    .from(schema.companyMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.companyMembers.userId))
    .where(and(eq(schema.companyMembers.companyId, c.id), eq(schema.companyMembers.isPublic, true), eq(schema.companyMembers.active, true)));
  const specialties = c.specialtyIds.length ? await db.select({ name: schema.specialties.name }).from(schema.specialties).where(inArray(schema.specialties.id, c.specialtyIds)) : [];
  const ratings = await publicRatings("company", c.id);
  const { id: _id, specialtyIds: _s, ...company } = c;
  void _id;
  void _s;
  return { company, services: svc, team, specialties: specialties.map((s) => s.name), ratings };
}

export const COMPANY_KINDS: Record<string, string> = { office: "مكتب هندسي", company: "شركة هندسية", contractor: "شركة مقاولات" };

/* ───────────── الاكتشاف الموحّد ───────────── */

export type ProviderKind = "engineer" | "company";
export type UnifiedFilters = Omit<EngineerFilters, "mode" | "limit"> & { type?: ProviderKind; limit?: number };

/**
 * بحث موحّد في المهندسين والشركات معاً بالقواعد نفسها، ثم دمج بالترتيب المعتمد نفسه
 * (الموثّق أولاً، ثم الأكثر أعمالاً مكتملة، ثم الأحدث).
 */
export async function searchProviders(f: UnifiedFilters = {}) {
  const limit = f.limit ?? 60;
  const { type, ...rest } = f;
  const [eng, com] = await Promise.all([
    type === "company" ? Promise.resolve([]) : searchEngineers({ ...rest, limit }),
    type === "engineer" ? Promise.resolve([]) : searchCompanies({ ...rest, limit }),
  ]);
  const all = [...eng.map((e) => ({ providerKind: "engineer" as const, ...e })), ...com.map((c) => ({ providerKind: "company" as const, ...c }))];
  all.sort(
    (a, b) =>
      Number(b.status === "verified") - Number(a.status === "verified") || b.completed - a.completed || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  return { results: all.slice(0, limit), engineers: eng.length, companies: com.length };
}

/** هل توجد بيانات تقييم كافية لإظهار فلتر «تقييم 4 فأكثر»؟ (مقدم خدمة عام واحد على الأقل له MIN_RATINGS_FOR_FILTER تقييمات) */
export async function ratingFilterAvailable(type?: ProviderKind) {
  const db = await requestDb();
  const checks: Promise<{ n: number }[]>[] = [];
  if (type !== "company")
    checks.push(db.select({ n: sql<number>`1` }).from(E).where(and(inArray(E.status, [...PUBLIC_PROVIDER_STATUSES]), sql`${ratingCount("engineer", ENG_ID)} >= ${MIN_RATINGS_FOR_FILTER}`)).limit(1));
  if (type !== "engineer")
    checks.push(db.select({ n: sql<number>`1` }).from(C).where(and(inArray(C.status, [...PUBLIC_PROVIDER_STATUSES]), sql`${ratingCount("company", COM_ID)} >= ${MIN_RATINGS_FOR_FILTER}`)).limit(1));
  return (await Promise.all(checks)).some((r) => r.length > 0);
}

/**
 * مؤشرات ثقة عامة لمقدمي خدمة معروفين بمعرّفاتهم (لصفحة مقارنة العروض): التقييم والخبرة وحالة الاستقبال.
 * بيانات عامة فقط، ولمن ملفه ظاهر للجمهور فقط.
 */
export async function providerTrust(items: { type: string; id: string }[]) {
  const db = await requestDb();
  const engIds = [...new Set(items.filter((i) => i.type === "engineer").map((i) => i.id))];
  const comIds = [...new Set(items.filter((i) => i.type === "company").map((i) => i.id))];
  const out = new Map<string, { rating: { count: number; average: number } | null; experience: string | null; accepting: boolean }>();
  if (engIds.length) {
    const rows = await db
      .select({ id: E.userId, years: E.yearsExperience, accepting: E.acceptingRequests, n: ratingCount("engineer", ENG_ID), a: ratingAvg("engineer", ENG_ID) })
      .from(E)
      .where(and(inArray(E.userId, engIds), inArray(E.status, [...PUBLIC_PROVIDER_STATUSES])));
    for (const r of rows) out.set(`engineer:${r.id}`, { rating: ratingOf(r.n, r.a), experience: r.years != null ? `${r.years} سنة خبرة` : null, accepting: r.accepting });
  }
  if (comIds.length) {
    const rows = await db
      .select({ id: C.id, founded: C.foundedYear, accepting: C.acceptingRequests, n: ratingCount("company", COM_ID), a: ratingAvg("company", COM_ID) })
      .from(C)
      .where(and(inArray(C.id, comIds), inArray(C.status, [...PUBLIC_PROVIDER_STATUSES])));
    for (const r of rows) out.set(`company:${r.id}`, { rating: ratingOf(r.n, r.a), experience: r.founded ? `تأسست ${r.founded}` : null, accepting: r.accepting });
  }
  return out;
}
