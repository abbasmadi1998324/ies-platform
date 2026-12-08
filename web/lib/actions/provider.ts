"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { and, eq, inArray, ne } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireUser, type CurrentUser } from "@/lib/auth/session";
import { toE164Iraq } from "@/lib/auth/phone";
import { governorates } from "@/lib/data/request-fields";
import { ActionError } from "@/lib/requests/core";
import { audit } from "@/lib/audit";
import { run } from "./result";
import {
  companyChecklist,
  engineerChecklist,
  ensureEngineerProfile,
  loadCompany,
  loadEngineer,
  MIN_COMPANY_SERVICES,
  MIN_ENGINEER_SERVICES,
  newSlug,
  providerContext,
  setProviderStatus,
  SLUG_RE,
} from "@/lib/market/provider-account";

export type FormState = { errors?: Record<string, string>; saved?: boolean };

const str = (fd: FormData, k: string, max = 2000) => String(fd.get(k) ?? "").trim().slice(0, max);
const list = (fd: FormData, k: string) =>
  str(fd, k, 1000)
    .split(/[،,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
const int = (fd: FormData, k: string, min: number, max: number) => {
  const v = str(fd, k).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  if (!v) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : NaN;
};
const isGov = (g: string) => governorates.some((x) => x.value === g);

async function editableContext(user: CurrentUser) {
  const ctx = await providerContext(user);
  if (ctx.kind === "none") throw new ActionError("هذا الحساب ليس حساب مقدم خدمة.");
  if (!ctx.canEdit) throw new ActionError("صلاحيتك في الشركة لا تسمح بالتعديل. يعدّل الملف مالك الحساب أو مدير الشركة.");
  return ctx;
}

/** الملف المرفوض أو الموقوف/المحظور لا يُعاد تلقائياً — التعديل لا يغيّر الحالة إلا من «غير مكتمل» */

/* ───────────── ملف المهندس ───────────── */

export async function saveEngineerProfile(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser(undefined, "/provider/profile");
  if (user.accountType !== "engineer") return { errors: { form: "هذا النموذج لحساب المهندس المستقل." } };
  const p = await ensureEngineerProfile(user);
  const e: Record<string, string> = {};
  const displayName = str(fd, "displayName", 120);
  const slug = str(fd, "slug", 40).toLowerCase();
  const governorate = str(fd, "governorate");
  const gradYear = int(fd, "graduationYear", 1960, new Date().getFullYear());
  const years = int(fd, "yearsExperience", 0, 60);
  if (displayName.length < 3) e.displayName = "أدخل الاسم المهني (3 أحرف على الأقل).";
  if (!SLUG_RE.test(slug)) e.slug = "أحرف إنجليزية صغيرة وأرقام وشرطة فقط (3–40).";
  if (governorate && !isGov(governorate)) e.governorate = "اختر المحافظة.";
  if (Number.isNaN(gradYear)) e.graduationYear = "سنة غير صحيحة.";
  if (Number.isNaN(years)) e.yearsExperience = "عدد غير صحيح.";
  const specialtyId = str(fd, "specialtyId") || null;
  const db = await getDb();
  if (specialtyId) {
    const [sp] = await db.select({ id: schema.specialties.id }).from(schema.specialties).where(eq(schema.specialties.id, specialtyId));
    if (!sp) e.specialtyId = "تخصص غير معروف.";
  }
  if (!e.slug) {
    const [taken] = await db.select({ id: schema.engineerProfiles.userId }).from(schema.engineerProfiles).where(and(eq(schema.engineerProfiles.slug, slug), ne(schema.engineerProfiles.userId, user.id)));
    if (taken) e.slug = "هذا الرابط مستخدم. اختر غيره.";
  }
  const links = [0, 1, 2]
    .map((i) => ({ label: str(fd, `linkLabel${i}`, 60), url: str(fd, `linkUrl${i}`, 300) }))
    .filter((l) => l.url);
  links.forEach((l, i) => {
    if (!/^https:\/\/[^\s]+$/i.test(l.url)) e[`linkUrl${i}`] = "رابط يبدأ بـ https://";
  });
  if (Object.keys(e).length) return { errors: e };

  await db
    .update(schema.engineerProfiles)
    .set({
      displayName,
      slug,
      title: str(fd, "title", 120),
      specialtyId,
      subSpecialties: list(fd, "subSpecialties"),
      governorate: governorate || null,
      city: str(fd, "city", 80) || null,
      remote: fd.get("remote") === "on",
      onsite: fd.get("onsite") === "on",
      bio: str(fd, "bio", 3000),
      degree: str(fd, "degree", 120) || null,
      university: str(fd, "university", 120) || null,
      graduationYear: gradYear,
      yearsExperience: years,
      certificates: list(fd, "certificates"),
      languages: list(fd, "languages"),
      software: list(fd, "software"),
      pricingNote: str(fd, "pricingNote", 300) || null,
      availability: str(fd, "availability", 200) || null,
      links: links.map((l) => ({ label: l.label || l.url, url: l.url })),
      acceptingRequests: fd.get("acceptingRequests") === "on",
      updatedAt: new Date(),
    })
    .where(eq(schema.engineerProfiles.userId, user.id));
  await audit(user.id, "provider.profile_updated", "engineer_profile", p.userId);
  return { saved: true };
}

/* ───────────── ملف الشركة ───────────── */

export async function saveCompanyProfile(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser(undefined, "/provider/profile");
  const ctx = await providerContext(user);
  const creating = ctx.kind === "none";
  if (creating && user.accountType !== "company") return { errors: { form: "هذا النموذج لحساب الشركة." } };
  if (ctx.kind === "engineer") return { errors: { form: "هذا النموذج لحساب الشركة." } };
  if (ctx.kind === "company" && !ctx.canEdit) return { errors: { form: "صلاحيتك لا تسمح بتعديل ملف الشركة." } };

  const e: Record<string, string> = {};
  const name = str(fd, "name", 160);
  const kind = str(fd, "kind");
  const governorate = str(fd, "governorate");
  const slug = str(fd, "slug", 40).toLowerCase() || newSlug("co");
  const founded = int(fd, "foundedYear", 1900, new Date().getFullYear());
  const staff = int(fd, "staffCount", 1, 100000);
  if (name.length < 3) e.name = "أدخل اسم الشركة أو المكتب.";
  if (!["office", "company", "contractor"].includes(kind)) e.kind = "اختر النوع.";
  if (governorate && !isGov(governorate)) e.governorate = "اختر المحافظة.";
  if (!SLUG_RE.test(slug)) e.slug = "أحرف إنجليزية صغيرة وأرقام وشرطة فقط (3–40).";
  if (Number.isNaN(founded)) e.foundedYear = "سنة غير صحيحة.";
  if (Number.isNaN(staff)) e.staffCount = "عدد غير صحيح.";
  const db = await getDb();
  const specialtyIds = fd.getAll("specialtyIds").map(String).slice(0, 12);
  if (specialtyIds.length) {
    const ok = await db.select({ id: schema.specialties.id }).from(schema.specialties).where(inArray(schema.specialties.id, specialtyIds));
    if (ok.length !== specialtyIds.length) e.specialtyIds = "تخصص غير معروف.";
  }
  if (!e.slug) {
    const [taken] = await db
      .select({ id: schema.companyProfiles.id })
      .from(schema.companyProfiles)
      .where(ctx.kind === "company" ? and(eq(schema.companyProfiles.slug, slug), ne(schema.companyProfiles.id, ctx.companyId)) : eq(schema.companyProfiles.slug, slug));
    if (taken) e.slug = "هذا الرابط مستخدم. اختر غيره.";
  }
  if (Object.keys(e).length) return { errors: e };

  const values = {
    name,
    slug,
    kind,
    description: str(fd, "description", 4000),
    foundedYear: founded,
    governorate: governorate || null,
    city: str(fd, "city", 80) || null,
    address: str(fd, "address", 200) || null,
    specialtyIds,
    staffCount: staff,
    acceptingRequests: creating ? true : fd.get("acceptingRequests") === "on",
    updatedAt: new Date(),
  };
  if (ctx.kind === "company") {
    await db.update(schema.companyProfiles).set(values).where(eq(schema.companyProfiles.id, ctx.companyId));
    await audit(user.id, "provider.company_updated", "company_profile", ctx.companyId);
    return { saved: true };
  }
  const [co] = await db.insert(schema.companyProfiles).values({ ...values, ownerId: user.id }).returning();
  await db.insert(schema.companyMembers).values({ companyId: co.id, userId: user.id, role: "owner" });
  await audit(user.id, "provider.company_created", "company_profile", co.id);
  redirect("/provider");
}

/* ───────────── الخدمات ───────────── */

export async function saveServices(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser(undefined, "/provider/services");
  const ctx = await editableContext(user);
  const ids = [...new Set(fd.getAll("serviceId").map(String))].slice(0, 80);
  const db = await getDb();
  const valid = ids.length ? await db.select({ id: schema.services.id }).from(schema.services).where(and(inArray(schema.services.id, ids), eq(schema.services.isActive, true))) : [];
  if (valid.length !== ids.length) return { errors: { form: "خدمة غير معروفة." } };
  const min = ctx.kind === "engineer" ? MIN_ENGINEER_SERVICES : MIN_COMPANY_SERVICES;
  if (ids.length < min) return { errors: { form: `اختر ${min === 1 ? "خدمة واحدة" : `${min} خدمات`} على الأقل.` } };
  const price = (id: string) => {
    const v = str(fd, `price_${id}`).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[,\s،]/g, "");
    if (!v) return null;
    const n = Number(v);
    return Number.isSafeInteger(n) && n > 0 && n < 1e13 ? n : NaN;
  };
  const rows = ids.map((id) => ({ id, priceFrom: price(id) }));
  const bad = rows.find((r) => Number.isNaN(r.priceFrom));
  if (bad) return { errors: { [`price_${bad.id}`]: "مبلغ غير صحيح (دينار، أرقام فقط)." } };

  // استبدال قائمة الخدمات (جدول ربط، لا يحمل سجلاً تاريخياً — التغيير مسجّل في audit_logs)
  if (ctx.kind === "engineer") {
    await db.delete(schema.engineerServices).where(eq(schema.engineerServices.engineerId, user.id));
    await db.insert(schema.engineerServices).values(rows.map((r) => ({ engineerId: user.id, serviceId: r.id, priceFrom: r.priceFrom })));
  } else {
    await db.delete(schema.companyServices).where(eq(schema.companyServices.companyId, ctx.companyId));
    await db.insert(schema.companyServices).values(rows.map((r) => ({ companyId: ctx.companyId, serviceId: r.id, priceFrom: r.priceFrom })));
  }
  await audit(user.id, "provider.services_updated", ctx.kind === "engineer" ? "engineer_profile" : "company_profile", ctx.kind === "engineer" ? user.id : ctx.companyId, { services: ids });
  return { saved: true };
}

/* ───────────── الإرسال للمراجعة ───────────── */

export async function submitForReview() {
  return run(async () => {
    const user = await requireUser(undefined, "/provider");
    const ctx = await editableContext(user);
    if (!user.phoneVerified) throw new ActionError("وثّق رقم هاتفك برمز تحقق أولاً (صفحة حسابي ← توثيق الرقم)، ثم أرسل الملف للمراجعة.");
    if (ctx.kind === "engineer") {
      await ensureEngineerProfile(user);
      const e = await loadEngineer(user.id);
      if (!e) throw new ActionError("الملف غير موجود.");
      if (!["incomplete", "rejected"].includes(e.profile.status)) throw new ActionError("الملف ليس في حالة تسمح بالإرسال.");
      const missing = engineerChecklist(e).filter((c) => !c.done);
      if (missing.length) throw new ActionError(`أكمل أولاً: ${missing.map((m) => m.label).join("، ")}`);
      await setProviderStatus("engineer", user.id, "pending_verification", user.id, "أرسله صاحب الملف للمراجعة");
    } else {
      const c = await loadCompany(ctx.companyId);
      if (!c) throw new ActionError("الملف غير موجود.");
      if (!["incomplete", "rejected"].includes(c.company.status)) throw new ActionError("الملف ليس في حالة تسمح بالإرسال.");
      const missing = companyChecklist(c).filter((x) => !x.done);
      if (missing.length) throw new ActionError(`أكمل أولاً: ${missing.map((m) => m.label).join("، ")}`);
      await setProviderStatus("company", ctx.companyId, "pending_verification", user.id, "أرسله صاحب الملف للمراجعة");
    }
    refresh();
    return {};
  });
}

/* ───────────── فريق الشركة ───────────── */

const ROLES = ["manager", "project_manager", "engineer", "requests_officer", "accountant"] as const;

export async function addMember(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser(undefined, "/provider/team");
  const ctx = await providerContext(user);
  if (ctx.kind !== "company" || !ctx.canEdit) return { errors: { form: "إدارة الفريق لمالك الحساب أو مدير الشركة فقط." } };
  const phone = toE164Iraq(str(fd, "phone"));
  const role = str(fd, "role") as (typeof ROLES)[number];
  if (!phone) return { errors: { phone: "رقم موبايل عراقي غير صحيح." } };
  if (!ROLES.includes(role)) return { errors: { role: "اختر الدور." } };
  if (role === "manager" && ctx.role !== "owner") return { errors: { role: "مالك الحساب فقط يضيف مديراً." } };
  const db = await getDb();
  const [member] = await db.select().from(schema.users).where(eq(schema.users.phone, phone)).limit(1);
  // لا ننشئ حسابات باسم الآخرين: يجب أن يكون للعضو حساب بكلمة مرور
  if (!member || !member.passwordHash || !member.isActive) return { errors: { phone: "لا يوجد حساب فعال بهذا الرقم. اطلب من الشخص إنشاء حساب أولاً ثم أضفه." } };
  if (member.role !== "client") return { errors: { phone: "لا يمكن إضافة حساب من فريق المنصة." } };
  const [other] = await db
    .select({ companyId: schema.companyMembers.companyId })
    .from(schema.companyMembers)
    .where(and(eq(schema.companyMembers.userId, member.id), eq(schema.companyMembers.active, true)));
  if (other && other.companyId !== ctx.companyId) return { errors: { phone: "هذا الحساب عضو في شركة أخرى." } };
  if (member.accountType === "engineer") {
    const [ep] = await db.select({ s: schema.engineerProfiles.status }).from(schema.engineerProfiles).where(eq(schema.engineerProfiles.userId, member.id));
    if (ep) return { errors: { phone: "هذا الحساب مهندس مستقل بملف خاص. لا يُضاف لشركة في هذه المرحلة." } };
  }
  await db
    .insert(schema.companyMembers)
    .values({ companyId: ctx.companyId, userId: member.id, role, publicTitle: str(fd, "publicTitle", 80) || null, isPublic: fd.get("isPublic") === "on" })
    .onConflictDoUpdate({
      target: [schema.companyMembers.companyId, schema.companyMembers.userId],
      set: { role, active: true, publicTitle: str(fd, "publicTitle", 80) || null, isPublic: fd.get("isPublic") === "on" },
    });
  await audit(user.id, "company.member_added", "company_profile", ctx.companyId, { member: member.id, role });
  return { saved: true };
}

export async function updateMember(fd: FormData) {
  const user = await requireUser(undefined, "/provider/team");
  const ctx = await providerContext(user);
  if (ctx.kind !== "company" || !ctx.canEdit) return;
  const memberId = str(fd, "userId");
  const db = await getDb();
  const [m] = await db.select().from(schema.companyMembers).where(and(eq(schema.companyMembers.companyId, ctx.companyId), eq(schema.companyMembers.userId, memberId)));
  if (!m || m.role === "owner") return;
  if (m.role === "manager" && ctx.role !== "owner") return;
  const op = str(fd, "op");
  if (op === "deactivate") await db.update(schema.companyMembers).set({ active: false, isPublic: false }).where(and(eq(schema.companyMembers.companyId, ctx.companyId), eq(schema.companyMembers.userId, memberId)));
  else if (op === "activate") await db.update(schema.companyMembers).set({ active: true }).where(and(eq(schema.companyMembers.companyId, ctx.companyId), eq(schema.companyMembers.userId, memberId)));
  else if (op === "togglePublic") await db.update(schema.companyMembers).set({ isPublic: !m.isPublic }).where(and(eq(schema.companyMembers.companyId, ctx.companyId), eq(schema.companyMembers.userId, memberId)));
  else return;
  await audit(user.id, `company.member_${op}`, "company_profile", ctx.companyId, { member: memberId });
  refresh();
}

/* ───────────── الوثائق ───────────── */

export async function archiveDocument(fd: FormData) {
  const user = await requireUser(undefined, "/provider/verification");
  const ctx = await editableContext(user);
  const id = str(fd, "id");
  const db = await getDb();
  const ownerId = ctx.kind === "engineer" ? user.id : ctx.companyId;
  const [d] = await db.select().from(schema.verificationDocuments).where(eq(schema.verificationDocuments.id, id));
  if (!d || d.ownerId !== ownerId || d.status === "accepted") return;
  // إخفاء لا حذف: الملف يبقى في التخزين وفي السجل
  await db.update(schema.verificationDocuments).set({ archivedAt: new Date() }).where(eq(schema.verificationDocuments.id, id));
  await audit(user.id, "provider.document_archived", "verification_document", id);
  refresh();
}
