"use server";

import { refresh } from "next/cache";
import { and, count, eq, gt, inArray, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { clientIp, getCurrentUser, requireUser } from "@/lib/auth/session";
import { ActionError } from "@/lib/requests/core";
import { audit } from "@/lib/audit";
import { overLimit } from "@/lib/rate-limit";
import { governorates } from "@/lib/data/request-fields";
import { JOB_DAYS, JOBS_PER_DAY, REPORT_REASONS, newSlug, validateJob, type JobErrors, type JobInput, type ReportReason } from "@/lib/jobs/core";
import { run } from "./result";

/**
 * إجراءات قسم الوظائف. النشر للحسابات الموثّقة الهاتف فقط.
 * الإدارة والشركات الموثّقة (مالك أو مدير) تُنشر مباشرة؛ غيرهم «بانتظار المراجعة» وتُبلَّغ الإدارة.
 */

const J = schema.jobs;
const GOVS = governorates.map((g) => g.value);
const expiry = () => new Date(Date.now() + JOB_DAYS * 864e5);

async function notifyUsers(ids: string[], n: { type: string; title: string; body?: string; link: string }) {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return;
  const db = await getDb();
  await db.insert(schema.notifications).values(uniq.map((userId) => ({ userId, type: n.type, title: n.title, body: n.body ?? null, link: n.link })));
}

async function adminIds() {
  const db = await getDb();
  return (await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.role, "admin"))).map((r) => r.id);
}

/** الشركة التي يربط بها المستخدم إعلانه: يجب أن يكون مالكها أو مديراً فيها */
async function ownCompany(userId: string, companyId: string | null) {
  if (!companyId) return null;
  const db = await getDb();
  const [c] = await db
    .select({ id: schema.companyProfiles.id, name: schema.companyProfiles.name, status: schema.companyProfiles.status })
    .from(schema.companyProfiles)
    .leftJoin(
      schema.companyMembers,
      and(eq(schema.companyMembers.companyId, schema.companyProfiles.id), eq(schema.companyMembers.userId, userId), eq(schema.companyMembers.active, true)),
    )
    .where(and(eq(schema.companyProfiles.id, companyId), or(eq(schema.companyProfiles.ownerId, userId), inArray(schema.companyMembers.role, ["owner", "manager"]))))
    .limit(1);
  if (!c) throw new ActionError("لا تملك صلاحية النشر باسم هذه الشركة.");
  return { ...c, verified: c.status === "verified" || c.status === "active" };
}

export type SaveJobResult = { ok: true; slug: string; status: string } | { ok: false; error: string; fields?: JobErrors };

export async function saveJob(raw: Partial<Record<keyof JobInput, unknown>>, slug?: string): Promise<SaveJobResult> {
  const { value, errors } = validateJob(raw, GOVS);
  if (Object.keys(errors).length) return { ok: false, error: "راجع الحقول المظللة.", fields: errors };
  const r = await run(async () => {
    const user = await requireUser(undefined, "/careers/new");
    const db = await getDb();
    const company = await ownCompany(user.id, value.companyId);
    const trusted = user.role === "admin" || !!company?.verified;
    const fields = { ...value, companyId: company?.id ?? null, updatedAt: new Date() };

    if (!slug) {
      const [{ n }] = await db.select({ n: count() }).from(J).where(and(eq(J.ownerId, user.id), gt(J.createdAt, new Date(Date.now() - 864e5))));
      if (Number(n) >= JOBS_PER_DAY) throw new ActionError(`وصلت إلى الحد اليومي (${JOBS_PER_DAY} إعلانات). حاول غداً.`);
      const now = new Date();
      const [job] = await db
        .insert(J)
        .values({ ...fields, slug: newSlug(), ownerId: user.id, status: trusted ? "published" : "pending", publishedAt: trusted ? now : null, expiresAt: trusted ? expiry() : null })
        .returning({ id: J.id, slug: J.slug, status: J.status });
      await audit(user.id, "job.created", "job", job.id, { status: job.status, title: value.title });
      if (!trusted) await notifyUsers(await adminIds(), { type: "job.pending", title: "إعلان وظيفة بانتظار المراجعة", body: `${value.title} — ${value.orgName}`, link: "/admin/jobs" });
      return { slug: job.slug, status: job.status };
    }

    const [cur] = await db.select().from(J).where(eq(J.slug, slug)).limit(1);
    if (!cur) throw new ActionError("الإعلان غير موجود.");
    if (cur.ownerId !== user.id && user.role !== "admin") throw new ActionError("لا تملك صلاحية تعديل هذا الإعلان.");
    // تعديل إعلان منشور أو مرفوض من حساب غير موثّق يعيده للمراجعة
    const status = cur.status === "closed" ? "closed" : trusted ? (cur.status === "rejected" ? "published" : cur.status === "pending" ? "published" : cur.status) : "pending";
    const publishing = status === "published" && cur.status !== "published";
    await db
      .update(J)
      .set({ ...fields, status, statusNote: status === "pending" ? null : cur.statusNote, ...(publishing ? { publishedAt: new Date(), expiresAt: expiry() } : {}) })
      .where(eq(J.id, cur.id));
    await audit(user.id, "job.updated", "job", cur.id, { from: cur.status, to: status });
    if (status === "pending" && cur.status !== "pending")
      await notifyUsers(await adminIds(), { type: "job.pending", title: "إعلان وظيفة معدّل بانتظار المراجعة", body: `${value.title} — ${value.orgName}`, link: "/admin/jobs" });
    return { slug: cur.slug, status };
  });
  return r.ok ? { ok: true, slug: r.slug, status: r.status } : { ok: false, error: r.error };
}

/** إجراءات صاحب الإعلان: إغلاق، تجديد 30 يوماً، إعادة فتح */
export async function ownerJobAction(slug: string, action: "close" | "renew" | "reopen") {
  return run<{ status: string }>(async () => {
    const user = await requireUser();
    const db = await getDb();
    const [cur] = await db.select().from(J).where(eq(J.slug, slug)).limit(1);
    if (!cur || (cur.ownerId !== user.id && user.role !== "admin")) throw new ActionError("الإعلان غير موجود.");
    let set: Partial<typeof J.$inferInsert>;
    if (action === "close") set = { status: "closed" };
    else if (action === "renew") {
      if (cur.status !== "published") throw new ActionError("يُجدد الإعلان المنشور فقط.");
      set = { expiresAt: expiry() };
    } else {
      if (cur.status !== "closed") throw new ActionError("الإعلان ليس مغلقاً.");
      const company = cur.companyId ? await ownCompany(cur.ownerId, cur.companyId).catch(() => null) : null;
      const trusted = user.role === "admin" || !!company?.verified;
      set = trusted ? { status: "published", publishedAt: cur.publishedAt ?? new Date(), expiresAt: expiry() } : { status: "pending" };
    }
    await db
      .update(J)
      .set({ ...set, updatedAt: new Date() })
      .where(eq(J.id, cur.id));
    await audit(user.id, `job.${action}`, "job", cur.id);
    refresh();
    return { status: set.status ?? cur.status };
  });
}

/** مراجعة الإدارة: نشر، رفض بسبب، أو إخفاء (إغلاق) */
export async function adminReviewJob(id: string, decision: "publish" | "reject" | "close" | "clear_reports", note?: string) {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    const db = await getDb();
    const [cur] = await db.select().from(J).where(eq(J.id, id)).limit(1);
    if (!cur) throw new ActionError("الإعلان غير موجود.");
    const reason = note?.trim().slice(0, 500) || null;
    if (decision === "reject" && !reason) throw new ActionError("اكتب سبب الرفض؛ يظهر لصاحب الإعلان.");
    const now = new Date();
    const set: Partial<typeof J.$inferInsert> =
      decision === "publish"
        ? { status: "published", statusNote: null, publishedAt: cur.publishedAt ?? now, expiresAt: cur.expiresAt && cur.expiresAt > now ? cur.expiresAt : expiry() }
        : decision === "reject"
          ? { status: "rejected", statusNote: reason }
          : decision === "close"
            ? { status: "closed", statusNote: reason }
            : { reports: 0 };
    await db
      .update(J)
      .set({ ...set, reviewedBy: admin.id, reviewedAt: now, updatedAt: now })
      .where(eq(J.id, id));
    await audit(admin.id, `job.admin_${decision}`, "job", id, { note: reason });
    if (decision === "publish") await notifyUsers([cur.ownerId], { type: "job.published", title: "نُشر إعلان الوظيفة", body: cur.title, link: `/careers/${cur.slug}` });
    if (decision === "reject") await notifyUsers([cur.ownerId], { type: "job.rejected", title: "لم يُنشر إعلان الوظيفة", body: `${cur.title}: ${reason}`, link: "/careers/mine" });
    if (decision === "close") await notifyUsers([cur.ownerId], { type: "job.closed", title: "أُخفي إعلان الوظيفة", body: reason ? `${cur.title}: ${reason}` : cur.title, link: "/careers/mine" });
    refresh();
    return {};
  });
}

/** إبلاغ زائر عن إعلان. بعد 3 إبلاغات يعود الإعلان للمراجعة تلقائياً حتى تنظر فيه الإدارة */
export async function reportJob(slug: string, reason: ReportReason, note?: string) {
  return run(async () => {
    if (!(reason in REPORT_REASONS)) throw new ActionError("اختر سبب الإبلاغ.");
    if (await overLimit("job_report", 10, 3600_000)) throw new ActionError("عدد كبير من الإبلاغات من هذا الجهاز. حاول لاحقاً.");
    const db = await getDb();
    const [cur] = await db.select({ id: J.id, status: J.status, reports: J.reports, title: J.title }).from(J).where(eq(J.slug, slug)).limit(1);
    if (!cur || cur.status !== "published") throw new ActionError("الإعلان غير متاح.");
    const user = await getCurrentUser();
    await db.insert(schema.jobReports).values({ jobId: cur.id, reason, note: note?.trim().slice(0, 500) || null, ip: await clientIp().catch(() => null) });
    const reports = cur.reports + 1;
    await db
      .update(J)
      .set({ reports: sql`${J.reports} + 1`, ...(reports >= 3 ? { status: "pending", statusNote: "أُعيد للمراجعة بعد إبلاغات من الزوار" } : {}) })
      .where(eq(J.id, cur.id));
    await audit(user?.id ?? null, "job.reported", "job", cur.id, { reason });
    if (reports === 1 || reports >= 3)
      await notifyUsers(await adminIds(), { type: "job.reported", title: reports >= 3 ? "إعلان وظيفة أُوقف بعد إبلاغات" : "إبلاغ عن إعلان وظيفة", body: `${cur.title} — ${REPORT_REASONS[reason]}`, link: "/admin/jobs?tab=reported" });
    return {};
  });
}
