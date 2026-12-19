import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./schema";
import { companyProfiles, specialties } from "./market-schema";

/**
 * قسم «الوظائف» (ترحيل 0017):
 * - jobs: إعلان وظيفة من شركة أو مكتب أو أي حساب موثّق الهاتف. التقديم خارج المنصة (واتساب أو بريد) — لا نجمع سيراً ذاتية.
 *   الحالة: pending (بانتظار المراجعة) ← published أو rejected، ويغلقه صاحبه بـ closed. المنشور المنتهي (expires_at مضى)
 *   يُعامل منتهياً في القراءة دون تغيير الحالة، ويجدده صاحبه.
 *   الشركات الموثّقة (عضو مالك/مدير في شركة حالتها verified أو active) والإدارة تُنشر إعلاناتهم مباشرة، والبقية تُراجع.
 * - job_reports: إبلاغات الزوار عن إعلان (وهمي، مخالف...). لا تُحذف.
 */

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id),
    /** شركة المعلن في السوق (اختياري) — منها علامة «موثّقة» */
    companyId: uuid("company_id").references(() => companyProfiles.id, { onDelete: "set null" }),
    orgName: text("org_name").notNull(),
    title: text("title").notNull(),
    specialtyId: uuid("specialty_id").references(() => specialties.id),
    governorate: text("governorate").notNull(),
    city: text("city"),
    workMode: text("work_mode").notNull().default("onsite"),
    jobType: text("job_type").notNull().default("full_time"),
    experience: text("experience").notNull().default("any"),
    positions: integer("positions").notNull().default(1),
    /** الراتب الشهري بالدينار (اختياري) */
    salaryMin: integer("salary_min"),
    salaryMax: integer("salary_max"),
    description: text("description").notNull(),
    requirements: text("requirements").notNull().default(""),
    benefits: text("benefits").notNull().default(""),
    /** رقم واتساب بصيغة دولية 9647xxxxxxxxx */
    applyWhatsapp: text("apply_whatsapp"),
    applyEmail: text("apply_email"),
    status: text("status").notNull().default("pending"),
    statusNote: text("status_note"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    views: integer("views").notNull().default(0),
    whatsappClicks: integer("whatsapp_clicks").notNull().default(0),
    emailClicks: integer("email_clicks").notNull().default(0),
    reports: integer("reports").notNull().default(0),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt,
    updatedAt,
  },
  (t) => [
    index("jobs_status_published_idx").on(t.status, t.publishedAt),
    index("jobs_owner_idx").on(t.ownerId),
    index("jobs_governorate_idx").on(t.governorate),
    check("jobs_status_check", sql`${t.status} IN ('pending', 'published', 'rejected', 'closed')`),
    check("jobs_job_type_check", sql`${t.jobType} IN ('full_time', 'part_time', 'contract', 'internship')`),
    check("jobs_work_mode_check", sql`${t.workMode} IN ('onsite', 'remote', 'hybrid')`),
    check("jobs_experience_check", sql`${t.experience} IN ('fresh', 'junior', 'mid', 'senior', 'any')`),
    check("jobs_positions_check", sql`${t.positions} >= 1`),
    check("jobs_salary_check", sql`${t.salaryMin} IS NULL OR ${t.salaryMax} IS NULL OR ${t.salaryMin} <= ${t.salaryMax}`),
    check("jobs_apply_check", sql`${t.applyWhatsapp} IS NOT NULL OR ${t.applyEmail} IS NOT NULL`),
  ],
);

export const jobReports = pgTable(
  "job_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    jobId: uuid("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    note: text("note"),
    ip: text("ip"),
    createdAt,
  },
  (t) => [index("job_reports_job_idx").on(t.jobId)],
);

export type Job = typeof jobs.$inferSelect;
