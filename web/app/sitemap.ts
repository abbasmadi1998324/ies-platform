import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requestDb } from "@/lib/market/db";
import { PUBLIC_PROVIDER_STATUSES } from "@/lib/market/catalog";
import { SITE_URL } from "@/lib/seo";

/**
 * sitemap.xml — خريطة الصفحات العامة لمحركات البحث.
 * الصفحات الثابتة دائماً، ثم من قاعدة البيانات: أقسام الخدمات والخدمات، ملفات المهندسين والشركات العامة، والوظائف المفتوحة.
 * تُبنى عند كل طلب (لا وقت البناء) حتى تظهر الملفات والوظائف الجديدة مباشرة؛ إذا تعذّرت قراءة جزء تُعاد بقية الخريطة.
 */
type Entry = MetadataRoute.Sitemap[number];

const STATIC: { path: string; priority: number; freq: Entry["changeFrequency"] }[] = [
  { path: "/", priority: 1, freq: "daily" },
  { path: "/services", priority: 0.9, freq: "weekly" },
  { path: "/tools", priority: 0.9, freq: "weekly" },
  { path: "/tools/cost", priority: 0.8, freq: "monthly" },
  { path: "/tools/prices", priority: 0.8, freq: "weekly" },
  { path: "/quantities", priority: 0.8, freq: "monthly" },
  { path: "/contracts", priority: 0.7, freq: "monthly" },
  { path: "/plan-3d", priority: 0.7, freq: "monthly" },
  { path: "/engineers", priority: 0.8, freq: "daily" },
  { path: "/companies", priority: 0.8, freq: "daily" },
  { path: "/careers", priority: 0.8, freq: "daily" },
  { path: "/specialties", priority: 0.6, freq: "monthly" },
  { path: "/join", priority: 0.7, freq: "monthly" },
  { path: "/about", priority: 0.6, freq: "monthly" },
  { path: "/resources", priority: 0.5, freq: "monthly" },
  { path: "/privacy", priority: 0.2, freq: "yearly" },
  { path: "/terms", priority: 0.2, freq: "yearly" },
];

const url = (path: string) => `${SITE_URL}${path === "/" ? "" : path}`;
const seg = (s: string) => encodeURIComponent(s);

async function safe<T>(label: string, f: () => Promise<T[]>): Promise<T[]> {
  try {
    return await f();
  } catch (e) {
    console.error(`[sitemap] تعذّرت قراءة ${label}:`, e);
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const now = new Date();
  const out: MetadataRoute.Sitemap = STATIC.map((s) => ({ url: url(s.path), lastModified: now, changeFrequency: s.freq, priority: s.priority }));

  const db = await requestDb();
  const Cat = schema.serviceCategories;
  const Svc = schema.services;
  const E = schema.engineerProfiles;
  const Co = schema.companyProfiles;
  const J = schema.jobs;

  const [cats, services, engineers, companies, jobs] = await Promise.all([
    safe("أقسام الخدمات", () => db.select({ slug: Cat.slug }).from(Cat).where(eq(Cat.isActive, true))),
    safe("الخدمات", () =>
      db
        .select({ cat: Cat.slug, slug: Svc.slug })
        .from(Svc)
        .innerJoin(Cat, eq(Svc.categoryId, Cat.id))
        .where(and(eq(Svc.isActive, true), eq(Cat.isActive, true))),
    ),
    safe("المهندسين", () => db.select({ slug: E.slug, at: E.updatedAt }).from(E).where(inArray(E.status, [...PUBLIC_PROVIDER_STATUSES]))),
    safe("الشركات", () => db.select({ slug: Co.slug, at: Co.updatedAt }).from(Co).where(inArray(Co.status, [...PUBLIC_PROVIDER_STATUSES]))),
    safe("الوظائف", () => db.select({ slug: J.slug, at: J.updatedAt }).from(J).where(and(eq(J.status, "published"), gt(J.expiresAt, sql`now()`)))),
  ]);

  for (const c of cats) out.push({ url: url(`/services/${seg(c.slug)}`), lastModified: now, changeFrequency: "weekly", priority: 0.8 });
  for (const s of services) out.push({ url: url(`/services/${seg(s.cat)}/${seg(s.slug)}`), lastModified: now, changeFrequency: "weekly", priority: 0.7 });
  for (const e of engineers) out.push({ url: url(`/engineers/${seg(e.slug)}`), lastModified: e.at, changeFrequency: "weekly", priority: 0.6 });
  for (const c of companies) out.push({ url: url(`/companies/${seg(c.slug)}`), lastModified: c.at, changeFrequency: "weekly", priority: 0.6 });
  for (const j of jobs) out.push({ url: url(`/careers/${seg(j.slug)}`), lastModified: j.at, changeFrequency: "daily", priority: 0.6 });

  return out;
}
