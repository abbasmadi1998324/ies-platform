import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { users } from "./schema";

/**
 * جداول سوق الخدمات الهندسية (المرحلتان 1 و2: الكتالوج والحسابات المهنية).
 * إضافية فقط — لا تمس جداول النموذج السابق (service_requests، quotes...).
 * المبالغ بالدينار العراقي كأعداد صحيحة (bigint) — لا أنواع عائمة.
 */

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/* ───────────── الكتالوج ───────────── */

/** التخصصات المهنية (معماري، إنشائي، مدني...) — يختار منها المهندس اختصاصه */
export const specialties = pgTable("specialties", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  sort: integer("sort").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt,
});

/** الأقسام الرئيسية للخدمات */
export const serviceCategories = pgTable("service_categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  /** اسم أيقونة lucide */
  icon: text("icon").notNull().default("Layers"),
  sort: integer("sort").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt,
  updatedAt,
});

/** الخدمات الفرعية — التعطيل بدل الحذف حتى لا تُفقد بيانات الطلبات السابقة */
export const services = pgTable(
  "services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => serviceCategories.id),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    /** مجموعة فرعية داخل القسم (مثل: الكهرباء / الصحيات / التكييف) */
    groupName: text("group_name"),
    /** نموذج الطلب المستخدم (المرحلة 3) */
    formKey: text("form_key").notNull().default("general"),
    /** remote | onsite */
    deliveryModes: text("delivery_modes").array().notNull().default(["remote"]),
    /** engineer | company | contractor */
    providerTypes: text("provider_types").array().notNull().default(["engineer", "company"]),
    /** تتطلب تحققاً خاصاً من أهلية مقدم الخدمة (مثل التصميم الإنشائي) */
    requiresVerification: boolean("requires_verification").notNull().default(false),
    /** تنبيه يظهر في صفحة الخدمة (نطاقها وحدودها) */
    notice: text("notice"),
    sort: integer("sort").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    createdAt,
    updatedAt,
  },
  (t) => [index("services_category_idx").on(t.categoryId, t.sort)],
);

/* ───────────── الحسابات المهنية ───────────── */

export const providerStatus = pgEnum("provider_status", ["incomplete", "pending_verification", "verified", "active", "suspended", "rejected", "banned"]);

export const engineerProfiles = pgTable(
  "engineer_profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    displayName: text("display_name").notNull(),
    title: text("title").notNull().default(""),
    specialtyId: uuid("specialty_id").references(() => specialties.id),
    subSpecialties: text("sub_specialties").array().notNull().default([]),
    governorate: text("governorate"),
    city: text("city"),
    remote: boolean("remote").notNull().default(true),
    onsite: boolean("onsite").notNull().default(false),
    bio: text("bio").notNull().default(""),
    degree: text("degree"),
    university: text("university"),
    graduationYear: integer("graduation_year"),
    yearsExperience: integer("years_experience"),
    certificates: text("certificates").array().notNull().default([]),
    languages: text("languages").array().notNull().default([]),
    software: text("software").array().notNull().default([]),
    pricingNote: text("pricing_note"),
    availability: text("availability"),
    links: jsonb("links").$type<{ label: string; url: string }[]>().notNull().default([]),
    avatarKey: text("avatar_key"),
    /** إيقاف استقبال الطلبات مؤقتاً دون إيقاف الحساب */
    acceptingRequests: boolean("accepting_requests").notNull().default(true),
    status: providerStatus("status").notNull().default("incomplete"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    statusNote: text("status_note"),
    completedCount: integer("completed_count").notNull().default(0),
    createdAt,
    updatedAt,
  },
  (t) => [index("engineer_profiles_status_idx").on(t.status), index("engineer_profiles_gov_idx").on(t.governorate)],
);

export const engineerServices = pgTable(
  "engineer_services",
  {
    engineerId: uuid("engineer_id")
      .notNull()
      .references(() => engineerProfiles.userId, { onDelete: "cascade" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id),
    /** سعر تقريبي يبدأ من (د.ع) — اختياري */
    priceFrom: bigint("price_from", { mode: "number" }),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.engineerId, t.serviceId] }), index("engineer_services_service_idx").on(t.serviceId)],
);

export const companyProfiles = pgTable(
  "company_profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    kind: text("kind").notNull().default("office"), // office | company | contractor
    description: text("description").notNull().default(""),
    foundedYear: integer("founded_year"),
    governorate: text("governorate"),
    city: text("city"),
    address: text("address"),
    contactPhone: text("contact_phone"),
    contactEmail: text("contact_email"),
    specialtyIds: uuid("specialty_ids").array().notNull().default([]),
    staffCount: integer("staff_count"),
    logoKey: text("logo_key"),
    coverKey: text("cover_key"),
    acceptingRequests: boolean("accepting_requests").notNull().default(true),
    status: providerStatus("status").notNull().default("incomplete"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    statusNote: text("status_note"),
    completedCount: integer("completed_count").notNull().default(0),
    createdAt,
    updatedAt,
  },
  (t) => [index("company_profiles_status_idx").on(t.status), index("company_profiles_owner_idx").on(t.ownerId)],
);

export const companyRole = pgEnum("company_role", ["owner", "manager", "project_manager", "engineer", "requests_officer", "accountant"]);

export const companyMembers = pgTable(
  "company_members",
  {
    companyId: uuid("company_id")
      .notNull()
      .references(() => companyProfiles.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: companyRole("role").notNull(),
    /** يظهر ضمن فريق العمل في الصفحة العامة */
    publicTitle: text("public_title"),
    isPublic: boolean("is_public").notNull().default(false),
    active: boolean("active").notNull().default(true),
    createdAt,
  },
  (t) => [
    primaryKey({ columns: [t.companyId, t.userId] }),
    index("company_members_user_idx").on(t.userId),
    // مالك واحد لكل شركة، وعضوية فعّالة واحدة لكل مستخدم (سياسة: لا عضوية في شركتين)
    uniqueIndex("company_members_one_owner_uq").on(t.companyId).where(sql`role = 'owner'`),
    uniqueIndex("company_members_one_active_uq").on(t.userId).where(sql`active`),
  ],
);

/**
 * دعوات الانضمام إلى فريق الشركة: المالك أو المدير يدعو، والعضو يقبل أو يرفض.
 * لا تُنشأ العضوية إلا بقبول المدعو قبل انتهاء الدعوة. لا تُحذف الدعوات (سجل) — مشغّل في القاعدة.
 * تغيير الأدوار وإنشاء العضويات محميّان في القاعدة (مشغّل ies_company_member_guard في 0014).
 */
export const companyInvitationStatus = pgEnum("company_invitation_status", ["pending", "accepted", "declined", "cancelled", "expired"]);

export const companyInvitations = pgTable(
  "company_invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: uuid("company_id")
      .notNull()
      .references(() => companyProfiles.id, { onDelete: "cascade" }),
    inviteeId: uuid("invitee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: companyRole("role").notNull(),
    publicTitle: text("public_title"),
    isPublic: boolean("is_public").notNull().default(false),
    invitedBy: uuid("invited_by")
      .notNull()
      .references(() => users.id),
    status: companyInvitationStatus("status").notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    /** من ألغى الدعوة (المالك أو المدير) */
    cancelledBy: uuid("cancelled_by").references(() => users.id),
    createdAt,
  },
  (t) => [
    index("company_invitations_invitee_idx").on(t.inviteeId, t.status),
    index("company_invitations_company_idx").on(t.companyId, t.status),
    uniqueIndex("company_invitations_pending_uq").on(t.companyId, t.inviteeId).where(sql`status = 'pending'`),
    check("company_invitations_role_ck", sql`${t.role} <> 'owner'`),
  ],
);

export const companyServices = pgTable(
  "company_services",
  {
    companyId: uuid("company_id")
      .notNull()
      .references(() => companyProfiles.id, { onDelete: "cascade" }),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id),
    priceFrom: bigint("price_from", { mode: "number" }),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.companyId, t.serviceId] }), index("company_services_service_idx").on(t.serviceId)],
);

/* ───────────── الإعدادات ───────────── */

/** إعدادات المنصة (نسبة العمولة الافتراضية...) — كل تعديل يُسجَّل في audit_logs */
export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt,
  updatedBy: uuid("updated_by").references(() => users.id),
});


/* ───────────── التحقق من مقدمي الخدمة ───────────── */

export const verificationDocStatus = pgEnum("verification_doc_status", ["pending", "accepted", "rejected"]);

/**
 * وثائق التحقق (هوية النقابة، الشهادة، تسجيل الشركة...). خاصة: لا تظهر للجمهور أبداً،
 * يراها صاحبها والإدارة فقط عبر روابط موقّعة مؤقتة.
 */
export const verificationDocuments = pgTable(
  "verification_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** engineer: معرف المستخدم · company: معرف الشركة */
    ownerType: text("owner_type").notNull(),
    ownerId: uuid("owner_id").notNull(),
    kind: text("kind").notNull(),
    fileName: text("file_name").notNull(),
    storageKey: text("storage_key").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    status: verificationDocStatus("status").notNull().default("pending"),
    note: text("note"),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    /** إخفاء بدل الحذف */
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [index("verification_docs_owner_idx").on(t.ownerType, t.ownerId)],
);

/** سجل تغيّر حالة مقدم الخدمة (من، متى، لماذا) */
export const providerStatusLog = pgTable(
  "provider_status_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerType: text("owner_type").notNull(),
    ownerId: uuid("owner_id").notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    note: text("note"),
    actorId: uuid("actor_id").references(() => users.id),
    createdAt,
  },
  (t) => [index("provider_status_log_owner_idx").on(t.ownerType, t.ownerId)],
);
