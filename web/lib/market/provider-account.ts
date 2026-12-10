import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/session";
import { ActionError } from "@/lib/requests/core";
import { audit } from "@/lib/audit";

/**
 * حساب مقدم الخدمة (مهندس مستقل أو شركة) — قراءة وتحقق من الاكتمال وتغيير الحالة.
 * الحالات: incomplete → (إرسال للمراجعة) pending_verification → (الإدارة) active | verified | rejected
 *          والإدارة تستطيع: suspended | banned. الملف العام يظهر فقط في active و verified.
 */

export type ProviderStatus = (typeof schema.providerStatus.enumValues)[number];

export const STATUS_LABELS: Record<ProviderStatus, string> = {
  incomplete: "جديد — بانتظار استكمال الملف",
  pending_verification: "بانتظار التحقق",
  verified: "موثّق",
  active: "فعال",
  suspended: "موقوف مؤقتاً",
  rejected: "مرفوض",
  banned: "محظور",
};

export const COMPANY_ROLE_LABELS: Record<(typeof schema.companyRole.enumValues)[number], string> = {
  owner: "مالك الحساب",
  manager: "مدير الشركة",
  project_manager: "مدير المشاريع",
  engineer: "مهندس",
  requests_officer: "مسؤول الطلبات",
  accountant: "محاسب",
};

/** أدوار تملك تعديل ملف الشركة وخدماتها وفريقها */
export const COMPANY_EDITORS = ["owner", "manager"] as const;

export const MIN_ENGINEER_SERVICES = 2;
export const MIN_COMPANY_SERVICES = 1;

export const DOC_KINDS = {
  engineer: { union_id: "هوية نقابة المهندسين العراقيين", degree: "شهادة التخرج", certificate: "شهادة مهنية أو دورة", other: "وثيقة أخرى" },
  company: { registration: "شهادة تسجيل الشركة أو المكتب", license: "إجازة ممارسة المهنة أو تصنيف المقاولين", union: "انتماء نقابي للمكتب", other: "وثيقة أخرى" },
} as const;

export const newSlug = (prefix: string) => `${prefix}-${randomBytes(4).toString("hex").slice(0, 7)}`;
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

export type ProviderContext =
  | { kind: "engineer"; userId: string; canEdit: true }
  | { kind: "company"; companyId: string; role: (typeof schema.companyRole.enumValues)[number]; canEdit: boolean }
  | { kind: "none"; accountType: CurrentUser["accountType"] };

/** سياق مقدم الخدمة للمستخدم الحالي: مهندس مستقل، أو عضو في شركة، أو لا شيء */
export async function providerContext(user: CurrentUser): Promise<ProviderContext> {
  const db = await getDb();
  if (user.accountType === "engineer") return { kind: "engineer", userId: user.id, canEdit: true };
  const [m] = await db
    .select({ companyId: schema.companyMembers.companyId, role: schema.companyMembers.role })
    .from(schema.companyMembers)
    .where(and(eq(schema.companyMembers.userId, user.id), eq(schema.companyMembers.active, true)))
    .orderBy(asc(schema.companyMembers.createdAt))
    .limit(1);
  if (m) return { kind: "company", companyId: m.companyId, role: m.role, canEdit: (COMPANY_EDITORS as readonly string[]).includes(m.role) };
  return { kind: "none", accountType: user.accountType };
}

export async function ensureEngineerProfile(user: CurrentUser) {
  const db = await getDb();
  const [p] = await db.select().from(schema.engineerProfiles).where(eq(schema.engineerProfiles.userId, user.id)).limit(1);
  if (p) return p;
  const [created] = await db
    .insert(schema.engineerProfiles)
    .values({ userId: user.id, slug: newSlug("eng"), displayName: user.fullName ?? "مهندس", governorate: user.governorate })
    .onConflictDoNothing()
    .returning();
  if (created) await audit(user.id, "provider.engineer_profile_created", "engineer_profile", user.id);
  return created ?? (await db.select().from(schema.engineerProfiles).where(eq(schema.engineerProfiles.userId, user.id)).limit(1))[0];
}

export async function loadEngineer(userId: string) {
  const db = await getDb();
  const [profile] = await db.select().from(schema.engineerProfiles).where(eq(schema.engineerProfiles.userId, userId)).limit(1);
  if (!profile) return null;
  const services = await db
    .select({ serviceId: schema.engineerServices.serviceId, priceFrom: schema.engineerServices.priceFrom })
    .from(schema.engineerServices)
    .where(eq(schema.engineerServices.engineerId, userId));
  const docs = await listDocs("engineer", userId);
  return { profile, services, docs };
}

export async function loadCompany(companyId: string) {
  const db = await getDb();
  const [company] = await db.select().from(schema.companyProfiles).where(eq(schema.companyProfiles.id, companyId)).limit(1);
  if (!company) return null;
  const services = await db
    .select({ serviceId: schema.companyServices.serviceId, priceFrom: schema.companyServices.priceFrom })
    .from(schema.companyServices)
    .where(eq(schema.companyServices.companyId, companyId));
  const members = await db
    .select({
      userId: schema.companyMembers.userId,
      role: schema.companyMembers.role,
      publicTitle: schema.companyMembers.publicTitle,
      isPublic: schema.companyMembers.isPublic,
      active: schema.companyMembers.active,
      name: schema.users.fullName,
      phone: schema.users.phone,
    })
    .from(schema.companyMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.companyMembers.userId))
    .where(eq(schema.companyMembers.companyId, companyId))
    .orderBy(asc(schema.companyMembers.createdAt));
  const docs = await listDocs("company", companyId);
  return { company, services, members, docs };
}

/** دعوات الانضمام المعلّقة لشركة (رقم المدعو فقط — لا يظهر اسمه قبل قبوله) */
export async function companyPendingInvitations(companyId: string) {
  const db = await getDb();
  return db
    .select({
      id: schema.companyInvitations.id,
      role: schema.companyInvitations.role,
      expiresAt: schema.companyInvitations.expiresAt,
      expired: sql<boolean>`${schema.companyInvitations.expiresAt} <= now()`,
      createdAt: schema.companyInvitations.createdAt,
      phone: schema.users.phone,
    })
    .from(schema.companyInvitations)
    .innerJoin(schema.users, eq(schema.users.id, schema.companyInvitations.inviteeId))
    .where(and(eq(schema.companyInvitations.companyId, companyId), eq(schema.companyInvitations.status, "pending")))
    .orderBy(asc(schema.companyInvitations.createdAt));
}

/** دعوات المستخدم الحالي (المعلّقة والأحدث) مع اسم الشركة */
export async function myInvitations(userId: string) {
  const db = await getDb();
  return db
    .select({
      id: schema.companyInvitations.id,
      role: schema.companyInvitations.role,
      status: schema.companyInvitations.status,
      expiresAt: schema.companyInvitations.expiresAt,
      expired: sql<boolean>`${schema.companyInvitations.expiresAt} <= now()`,
      createdAt: schema.companyInvitations.createdAt,
      company: schema.companyProfiles.name,
    })
    .from(schema.companyInvitations)
    .innerJoin(schema.companyProfiles, eq(schema.companyProfiles.id, schema.companyInvitations.companyId))
    .where(eq(schema.companyInvitations.inviteeId, userId))
    .orderBy(desc(schema.companyInvitations.createdAt))
    .limit(30);
}

export async function listDocs(ownerType: "engineer" | "company", ownerId: string) {
  const db = await getDb();
  return db
    .select()
    .from(schema.verificationDocuments)
    .where(and(eq(schema.verificationDocuments.ownerType, ownerType), eq(schema.verificationDocuments.ownerId, ownerId), isNull(schema.verificationDocuments.archivedAt)))
    .orderBy(asc(schema.verificationDocuments.createdAt));
}

export type CheckItem = { key: string; label: string; done: boolean; href: string };

export function engineerChecklist(e: NonNullable<Awaited<ReturnType<typeof loadEngineer>>>): CheckItem[] {
  const p = e.profile;
  return [
    { key: "basics", label: "البيانات الأساسية: الاسم المهني، المسمى، التخصص، المحافظة", done: !!(p.displayName.trim().length >= 3 && p.title.trim() && p.specialtyId && p.governorate), href: "/provider/profile" },
    { key: "bio", label: "نبذة مهنية (30 حرفاً على الأقل)", done: p.bio.trim().length >= 30, href: "/provider/profile" },
    { key: "mode", label: "طريقة العمل: عن بُعد أو ميداني", done: p.remote || p.onsite, href: "/provider/profile" },
    { key: "services", label: `اختيار ${MIN_ENGINEER_SERVICES} خدمات على الأقل`, done: e.services.length >= MIN_ENGINEER_SERVICES, href: "/provider/services" },
    { key: "docs", label: "رفع وثيقة تحقق واحدة على الأقل (هوية النقابة أو الشهادة)", done: e.docs.length > 0, href: "/provider/verification" },
  ];
}

export function companyChecklist(c: NonNullable<Awaited<ReturnType<typeof loadCompany>>>): CheckItem[] {
  const co = c.company;
  return [
    { key: "basics", label: "البيانات الأساسية: الاسم، النوع، المحافظة", done: !!(co.name.trim().length >= 3 && co.kind && co.governorate), href: "/provider/profile" },
    { key: "bio", label: "تعريف بالشركة (30 حرفاً على الأقل)", done: co.description.trim().length >= 30, href: "/provider/profile" },
    { key: "specialties", label: "تخصص واحد على الأقل", done: co.specialtyIds.length > 0, href: "/provider/profile" },
    { key: "services", label: `اختيار ${MIN_COMPANY_SERVICES} خدمة على الأقل`, done: c.services.length >= MIN_COMPANY_SERVICES, href: "/provider/services" },
    { key: "docs", label: "رفع وثيقة تسجيل الشركة أو إجازة الممارسة", done: c.docs.length > 0, href: "/provider/verification" },
  ];
}

/** تغيير الحالة مع التسجيل في سجل الحالات وسجل العمليات */
/** رقم هاتف صاحب الملف (المهندس، أو مالك الشركة) مُثبت برمز OTP؟ */
export async function providerPhoneVerified(ownerType: "engineer" | "company", ownerId: string) {
  const db = await getDb();
  let userId = ownerId;
  if (ownerType === "company") {
    const [c] = await db.select({ ownerId: schema.companyProfiles.ownerId }).from(schema.companyProfiles).where(eq(schema.companyProfiles.id, ownerId)).limit(1);
    if (!c) return false;
    userId = c.ownerId;
  }
  const [u] = await db.select({ v: schema.users.phoneVerifiedAt }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  return !!u?.v;
}

export async function setProviderStatus(ownerType: "engineer" | "company", ownerId: string, to: ProviderStatus, actorId: string, note?: string | null) {
  const db = await getDb();
  // لا تفعيل ولا توثيق لمقدم خدمة لم يثبت ملكية رقمه
  if ((to === "active" || to === "verified") && !(await providerPhoneVerified(ownerType, ownerId))) throw new ActionError("لا يمكن التفعيل: رقم هاتف صاحب الملف غير موثّق برمز تحقق. يوثّقه من صفحة حسابه أولاً.");
  const table = ownerType === "engineer" ? schema.engineerProfiles : schema.companyProfiles;
  const idCol = ownerType === "engineer" ? schema.engineerProfiles.userId : schema.companyProfiles.id;
  const [cur] = await db.select({ status: table.status }).from(table).where(eq(idCol, ownerId)).limit(1);
  if (!cur) throw new ActionError("الملف غير موجود.");
  const patch: Record<string, unknown> = { status: to, statusNote: note ?? null, updatedAt: new Date() };
  if (to === "verified") patch.verifiedAt = new Date();
  await db.update(table).set(patch).where(eq(idCol, ownerId));
  await db.insert(schema.providerStatusLog).values({ ownerType, ownerId, fromStatus: cur.status, toStatus: to, note: note ?? null, actorId });
  await audit(actorId, "provider.status_changed", ownerType === "engineer" ? "engineer_profile" : "company_profile", ownerId, { from: cur.status, to, note: note ?? null });
}

export async function statusHistory(ownerType: "engineer" | "company", ownerId: string) {
  const db = await getDb();
  return db
    .select({ from: schema.providerStatusLog.fromStatus, to: schema.providerStatusLog.toStatus, note: schema.providerStatusLog.note, at: schema.providerStatusLog.createdAt, actor: schema.users.fullName })
    .from(schema.providerStatusLog)
    .leftJoin(schema.users, eq(schema.users.id, schema.providerStatusLog.actorId))
    .where(and(eq(schema.providerStatusLog.ownerType, ownerType), eq(schema.providerStatusLog.ownerId, ownerId)))
    .orderBy(asc(schema.providerStatusLog.createdAt));
}
