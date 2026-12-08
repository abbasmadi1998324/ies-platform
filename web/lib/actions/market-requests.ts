"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser, requireUser, type CurrentUser } from "@/lib/auth/session";
import { getOrCreateGuest } from "@/lib/auth/guest";
import { assertDraftQuota, assertSubmitQuota } from "@/lib/market/limits";
import { governorates } from "@/lib/data/request-fields";
import { normalizeDigits, validateFields } from "@/lib/forms/validate";
import { ActionError } from "@/lib/requests/core";
import { audit } from "@/lib/audit";
import { run } from "./result";
import { getCommissionRateBp, getSetting } from "@/lib/market/settings";
import { adminIds } from "@/lib/requests/core";
import {
  CANCELLABLE_STATUSES,
  OPEN_STATUSES,
  SELECTABLE_STATUSES,
  getRequestForm,
  getRequestRow,
  logRequestStatus,
  matchingProvidersFor,
  notifyMarket,
  providerRequestAccess,
  providerUserIds,
  refreshProposalCount,
  requestNumber,
  type MarketRequest,
  type RequestStatus,
} from "@/lib/market/requests";
import type { ProposalTerms } from "@/lib/db/market-request-schema";
import { ensureAgreement } from "@/lib/market/agreements";
import { getWorkspaceByRequest } from "@/lib/market/workspace";

export type RequestFormState = { errors?: Record<string, string> };

const str = (fd: FormData, k: string, max = 3000) => String(fd.get(k) ?? "").trim().slice(0, max);
const isGov = (g: string) => governorates.some((x) => x.value === g);
const UUID = /^[0-9a-f-]{36}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const today = () => new Date().toISOString().slice(0, 10);

/** مبلغ بالدينار: أرقام عربية أو لاتينية مع فواصل */
function money(fd: FormData, k: string): number | null | typeof NaN {
  const v = normalizeDigits(str(fd, k, 30)).replace(/[,،٬\s]/g, "");
  if (!v) return null;
  const n = Number(v);
  return Number.isSafeInteger(n) && n >= 0 && n <= 1e13 ? n : NaN;
}

function intIn(fd: FormData, k: string, min: number, max: number) {
  const v = normalizeDigits(str(fd, k, 10));
  if (!v) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : NaN;
}

const clientLink = (id: string) => `/my-requests/${id}`;
const providerLink = (id: string) => `/provider/requests/${id}`;

async function setRequestStatus(r: Pick<MarketRequest, "id" | "status">, to: RequestStatus, actorId: string, note?: string | null, extra: Partial<MarketRequest> = {}) {
  const db = await getDb();
  await db
    .update(schema.marketRequests)
    .set({ ...extra, status: to, updatedAt: new Date() })
    .where(eq(schema.marketRequests.id, r.id));
  await logRequestStatus(r.id, r.status, to, actorId, note);
}

/** طلب يملكه المستخدم الحالي (عميل مسجّل أو ضيف) */
async function ownRequest(user: CurrentUser | null, id: string) {
  if (!user) throw new ActionError("انتهت الجلسة. افتح الطلب من جديد.");
  const row = await getRequestRow(id);
  if (!row || row.request.clientId !== user.id) throw new ActionError("الطلب غير موجود.");
  return row;
}

/* ───────────── العميل: إنشاء الطلب ───────────── */

/** حفظ مسودة الطلب (يُسمح للضيف — الحساب يُطلب عند الإرسال) */
export async function saveRequestDraft(_prev: RequestFormState, fd: FormData): Promise<RequestFormState> {
  const db = await getDb();
  const serviceId = str(fd, "serviceId", 40);
  const requestId = str(fd, "requestId", 40);
  if (!UUID.test(serviceId) || (requestId && !UUID.test(requestId))) return { errors: { form: "الخدمة غير متاحة." } };
  const [service] = await db.select().from(schema.services).where(and(eq(schema.services.id, serviceId), eq(schema.services.isActive, true))).limit(1);
  if (!service) return { errors: { form: "الخدمة غير متاحة." } };
  const form = await getRequestForm(service.formKey);

  const e: Record<string, string> = {};
  const title = str(fd, "title", 140);
  if (title.length < 5 || title.length > 120) e.title = "اكتب عنواناً مختصراً للطلب (5 إلى 120 حرفاً).";
  const description = str(fd, "description", 4000);
  if (description.length < 20) e.description = "صف الطلب بوضوح (20 حرفاً على الأقل).";
  else if (description.length > 3000) e.description = "الحد الأقصى 3000 حرف.";
  const deliveryMode = str(fd, "deliveryMode", 10) || service.deliveryModes[0];
  if (!service.deliveryModes.includes(deliveryMode)) e.deliveryMode = "اختر طريقة التنفيذ.";
  const governorate = str(fd, "governorate", 40);
  if (governorate && !isGov(governorate)) e.governorate = "اختر محافظة من القائمة.";
  if (deliveryMode === "onsite" && !governorate) e.governorate = "الخدمة الميدانية تتطلب تحديد المحافظة.";
  const city = str(fd, "city", 80);
  if (deliveryMode === "onsite" && city.length < 2) e.city = "حدد المدينة أو المنطقة.";
  const budgetMin = money(fd, "budgetMin");
  const budgetMax = money(fd, "budgetMax");
  if (Number.isNaN(budgetMin)) e.budgetMin = "أدخل مبلغاً صحيحاً بالدينار.";
  if (Number.isNaN(budgetMax)) e.budgetMax = "أدخل مبلغاً صحيحاً بالدينار.";
  if (!e.budgetMin && !e.budgetMax && budgetMin !== null && budgetMax !== null && budgetMax < budgetMin) e.budgetMax = "الحد الأعلى أقل من الأدنى.";
  const desiredDate = str(fd, "desiredDate", 12);
  if (desiredDate && (!DATE_RE.test(desiredDate) || desiredDate < today())) e.desiredDate = "اختر تاريخاً قادماً.";
  const { values: answers, errors: fieldErrors } = validateFields(form.fields, fd);
  Object.assign(e, fieldErrors);
  if (Object.keys(e).length) return { errors: e };

  const user = await getOrCreateGuest();
  if (user.role === "admin") return { errors: { form: "حساب الإدارة لا يقدّم طلبات خدمة." } };
  const values = {
    serviceId,
    title,
    description,
    answers,
    deliveryMode,
    governorate: governorate || null,
    city: city || null,
    budgetMin: budgetMin as number | null,
    budgetMax: budgetMax as number | null,
    desiredDate: desiredDate || null,
    updatedAt: new Date(),
  };
  let id = requestId;
  if (requestId) {
    const row = await ownRequest(user, requestId).catch(() => null);
    if (!row) return { errors: { form: "الطلب غير موجود." } };
    if (row.request.status !== "draft") return { errors: { form: "لا يمكن تعديل الطلب بعد إرساله." } };
    await db.update(schema.marketRequests).set(values).where(eq(schema.marketRequests.id, requestId));
    await audit(user.id, "market_request.draft_updated", "market_request", requestId);
  } else {
    try {
      await assertDraftQuota(user.id);
    } catch (e) {
      return { errors: { form: (e as Error).message } };
    }
    const [created] = await db.insert(schema.marketRequests).values({ ...values, clientId: user.id }).returning({ id: schema.marketRequests.id });
    id = created.id;
    await logRequestStatus(id, null, "draft", user.id);
    await audit(user.id, "market_request.draft_created", "market_request", id, { service: service.slug });
  }
  redirect(`/my-requests/${id}`);
}

/** إرسال الطلب: يتطلب حساباً مسجّلاً. يُنشر للمطابقين أو ينتظر المراجعة الأولية حسب إعداد المنصة */
export async function submitRequest(requestId: string) {
  return run<{ needAccount?: boolean; status?: RequestStatus; notified?: number }>(async () => {
    const user = await getCurrentUser();
    const row = await ownRequest(user, requestId);
    if (!user!.phone || !user!.fullName) return { needAccount: true };
    if (!user!.phoneVerified) throw new ActionError("وثّق رقم هاتفك برمز تحقق قبل نشر الطلب (صفحة حسابي ← توثيق الرقم). المسودة محفوظة.");
    const r = row.request;
    if (r.status !== "draft") throw new ActionError("الطلب أُرسل مسبقاً.");
    await assertSubmitQuota(user!.id);
    const reviewRequired = (await getSetting<boolean>("request_review_required", false)) === true;
    const now = new Date();
    if (reviewRequired) {
      await setRequestStatus(r, "pending_review", user!.id, null, { submittedAt: now });
      await notifyMarket(await adminIds(), { type: "market_request.review", title: `طلب جديد بانتظار المراجعة الأولية ${requestNumber(r.number)}`, body: r.title, link: `/admin/market-requests` });
      await audit(user!.id, "market_request.submitted", "market_request", r.id, { review: true });
      refresh();
      return { status: "pending_review" as const };
    }
    const notified = await publish({ ...r, status: "draft" }, user!.id, now);
    await audit(user!.id, "market_request.submitted", "market_request", r.id, { notified });
    refresh();
    return { status: "published" as const, notified };
  });
}

/** نشر الطلب وإشعار مقدمي الخدمة المطابقين — يُستدعى عند الإرسال أو عند موافقة الإدارة */
async function publish(r: MarketRequest, actorId: string, now = new Date()) {
  await setRequestStatus(r, "published", actorId, null, { submittedAt: r.submittedAt ?? now, publishedAt: now });
  const providers = await matchingProvidersFor(r);
  const users = (await Promise.all(providers.map((p) => providerUserIds(p.type, p.id)))).flat();
  await notifyMarket(users, { type: "market_request.new", title: `طلب جديد يطابق خدماتك: ${r.title}`, body: requestNumber(r.number), link: providerLink(r.id) });
  return providers.length;
}

export async function cancelRequest(input: { requestId: string; reason: string }) {
  return run(async () => {
    const user = await getCurrentUser();
    const row = await ownRequest(user, input.requestId);
    const r = row.request;
    if (!CANCELLABLE_STATUSES.includes(r.status)) throw new ActionError("لا يمكن إلغاء الطلب في حالته الحالية.");
    const reason = input.reason.trim().slice(0, 500);
    if (r.status !== "draft" && reason.length < 3) throw new ActionError("اكتب سبب الإلغاء.");
    await setRequestStatus(r, "cancelled", user!.id, reason || null, { cancelReason: reason || null });
    const db = await getDb();
    const open = await db
      .update(schema.proposals)
      .set({ status: "not_selected", decidedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(schema.proposals.requestId, r.id), inArray(schema.proposals.status, ["submitted", "revision_requested"])))
      .returning({ type: schema.proposals.providerType, id: schema.proposals.providerId });
    for (const p of open) await notifyMarket(await providerUserIds(p.type, p.id), { type: "market_request.cancelled", title: `ألغى العميل الطلب ${requestNumber(r.number)}`, body: r.title, link: providerLink(r.id) });
    await audit(user!.id, "market_request.cancelled", "market_request", r.id, { reason });
    refresh();
    return {};
  });
}

/** إيقاف استقبال العروض (الانتقال إلى «بانتظار اختيار مقدم الخدمة») أو إعادة فتحه */
export async function setReceiving(input: { requestId: string; open: boolean }) {
  return run(async () => {
    const user = await getCurrentUser();
    const row = await ownRequest(user, input.requestId);
    const r = row.request;
    if (input.open) {
      if (r.status !== "awaiting_selection") throw new ActionError("الطلب ليس متوقفاً عن استقبال العروض.");
      await setRequestStatus(r, r.proposalCount > 0 ? "receiving_proposals" : "published", user!.id, "أعاد العميل فتح استقبال العروض");
    } else {
      if (!OPEN_STATUSES.includes(r.status)) throw new ActionError("الطلب لا يستقبل عروضاً حالياً.");
      if (r.proposalCount === 0) throw new ActionError("لم تصل عروض بعد.");
      await setRequestStatus(r, "awaiting_selection", user!.id, "أوقف العميل استقبال عروض جديدة");
    }
    refresh();
    return {};
  });
}

export async function archiveRequestFile(fileId: string) {
  return run(async () => {
    const user = await getCurrentUser();
    const db = await getDb();
    const [f] = await db.select().from(schema.marketRequestFiles).where(eq(schema.marketRequestFiles.id, fileId)).limit(1);
    if (!f) throw new ActionError("الملف غير موجود.");
    const row = await ownRequest(user, f.requestId);
    if (row.request.status !== "draft") throw new ActionError("بعد إرسال الطلب تبقى الملفات ظاهرة لمقدمي العروض. يمكنك إضافة ملفات جديدة فقط.");
    await db.update(schema.marketRequestFiles).set({ archivedAt: new Date() }).where(eq(schema.marketRequestFiles.id, fileId));
    await audit(user!.id, "market_request.file_archived", "market_request_file", fileId);
    refresh();
    return {};
  });
}

/* ───────────── العميل: قرارات العروض ───────────── */

async function clientProposal(proposalId: string) {
  const user = await requireUser();
  const db = await getDb();
  const [p] = await db.select().from(schema.proposals).where(eq(schema.proposals.id, proposalId)).limit(1);
  if (!p) throw new ActionError("العرض غير موجود.");
  const row = await ownRequest(user, p.requestId);
  return { user, p, r: row.request };
}

export async function decideProposal(input: { proposalId: string; action: "accept" | "reject" | "revise"; note?: string }) {
  return run(async () => {
    const { user, p, r } = await clientProposal(input.proposalId);
    const db = await getDb();
    const note = input.note?.trim().slice(0, 1500) || null;
    const providerUsers = await providerUserIds(p.providerType, p.providerId);

    if (input.action === "accept") {
      if (!SELECTABLE_STATUSES.includes(r.status)) throw new ActionError("لا يمكن قبول عروض في حالة الطلب الحالية.");
      if (p.status !== "submitted") throw new ActionError(p.status === "revision_requested" ? "طلبت تعديل هذا العرض؛ انتظر النسخة المعدّلة قبل القبول." : "هذا العرض غير متاح للقبول.");
      // لا يتحول العرض إلى اتفاق قبل وضوح أساسياته
      if (!(p.price > 0 && p.durationDays > 0 && p.description.trim() && p.deliverables.length)) throw new ActionError("العرض ينقصه السعر أو المدة أو المخرجات. اطلب من مقدم الخدمة استكماله.");
      const [won] = await db
        .update(schema.marketRequests)
        .set({ acceptedProposalId: p.id, status: "awaiting_agreement", updatedAt: new Date() })
        .where(and(eq(schema.marketRequests.id, r.id), inArray(schema.marketRequests.status, SELECTABLE_STATUSES), isNull(schema.marketRequests.acceptedProposalId)))
        .returning({ id: schema.marketRequests.id });
      if (!won) throw new ActionError("تم اختيار عرض لهذا الطلب مسبقاً.");
      await logRequestStatus(r.id, r.status, "awaiting_agreement", user.id, "اختار العميل عرضاً");
      await db.update(schema.proposals).set({ status: "accepted", decidedAt: new Date(), clientNote: note, updatedAt: new Date() }).where(eq(schema.proposals.id, p.id));
      const others = await db
        .update(schema.proposals)
        .set({ status: "not_selected", decidedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(schema.proposals.requestId, r.id), ne(schema.proposals.id, p.id), inArray(schema.proposals.status, ["submitted", "revision_requested"])))
        .returning({ type: schema.proposals.providerType, id: schema.proposals.providerId });
      await notifyMarket(providerUsers, { type: "proposal.accepted", title: `قبل العميل عرضك على الطلب ${requestNumber(r.number)}`, body: "الخطوة التالية: إعداد الاتفاق والموافقة عليه من الطرفين.", link: providerLink(r.id) });
      for (const o of others) await notifyMarket(await providerUserIds(o.type, o.id), { type: "proposal.not_selected", title: `اختار العميل عرضاً آخر للطلب ${requestNumber(r.number)}`, body: r.title, link: providerLink(r.id) });
      await audit(user.id, "proposal.accepted", "proposal", p.id, { requestId: r.id, price: p.price });
      // المرحلة 4: يُنشأ الاتفاق (النسخة 1 من العرض المختار) لمراجعته وموافقة الطرفين
      await ensureAgreement(r.id);
    } else if (input.action === "reject") {
      if (!["submitted", "revision_requested"].includes(p.status)) throw new ActionError("لا يمكن رفض هذا العرض في حالته الحالية.");
      if (!SELECTABLE_STATUSES.includes(r.status)) throw new ActionError("الطلب مغلق.");
      await db.update(schema.proposals).set({ status: "rejected", clientNote: note, decidedAt: new Date(), updatedAt: new Date() }).where(eq(schema.proposals.id, p.id));
      await notifyMarket(providerUsers, { type: "proposal.rejected", title: `رفض العميل عرضك على الطلب ${requestNumber(r.number)}`, body: note ?? undefined, link: providerLink(r.id) });
      await audit(user.id, "proposal.rejected", "proposal", p.id, { note });
    } else {
      if (!note || note.length < 5) throw new ActionError("اكتب ما تريد تعديله في العرض.");
      if (p.status !== "submitted") throw new ActionError("لا يمكن طلب تعديل هذا العرض في حالته الحالية.");
      if (!SELECTABLE_STATUSES.includes(r.status)) throw new ActionError("الطلب مغلق.");
      await db.update(schema.proposals).set({ status: "revision_requested", clientNote: note, updatedAt: new Date() }).where(eq(schema.proposals.id, p.id));
      if (r.status !== "negotiating") await setRequestStatus(r, "negotiating", user.id, "طلب العميل تعديل عرض");
      await notifyMarket(providerUsers, { type: "proposal.revision_requested", title: `طلب العميل تعديل عرضك على ${requestNumber(r.number)}`, body: note, link: providerLink(r.id) });
      await audit(user.id, "proposal.revision_requested", "proposal", p.id, { note });
    }
    refresh();
    return {};
  });
}

/* ───────────── الأسئلة حول العرض (الطرفان) ───────────── */

export async function sendProposalMessage(_prev: RequestFormState, fd: FormData): Promise<RequestFormState> {
  const user = await requireUser();
  const proposalId = str(fd, "proposalId", 40);
  const body = str(fd, "body", 2100);
  if (body.length < 2) return { errors: { body: "اكتب رسالتك." } };
  if (body.length > 2000) return { errors: { body: "الحد الأقصى 2000 حرف." } };
  const db = await getDb();
  const [p] = await db.select().from(schema.proposals).where(eq(schema.proposals.id, proposalId)).limit(1);
  if (!p) return { errors: { form: "العرض غير موجود." } };
  const row = await getRequestRow(p.requestId);
  if (!row) return { errors: { form: "الطلب غير موجود." } };
  let side: "client" | "provider";
  if (row.request.clientId === user.id) side = "client";
  else {
    const access = await providerRequestAccess(user, p.requestId);
    if (!access?.proposal || access.proposal.id !== p.id) return { errors: { form: "لا تملك صلاحية المراسلة على هذا العرض." } };
    side = "provider";
  }
  if (["cancelled", "completed"].includes(row.request.status) || ["withdrawn", "rejected", "not_selected"].includes(p.status)) return { errors: { form: "المراسلة مغلقة على هذا العرض." } };
  // بعد اعتماد الاتفاق تنتقل المراسلة إلى مساحة العمل (بصلاحيات أدوار التنفيذ)
  if (p.status === "accepted" && (await getWorkspaceByRequest(p.requestId))) return { errors: { form: "بعد اعتماد الاتفاق تتم المراسلة من مساحة العمل." } };
  await db.insert(schema.proposalMessages).values({ proposalId: p.id, requestId: p.requestId, senderId: user.id, side, body });
  const n = requestNumber(row.request.number);
  if (side === "client") await notifyMarket(await providerUserIds(p.providerType, p.providerId), { type: "proposal.message", title: `سؤال من العميل حول عرضك على ${n}`, body: body.slice(0, 200), link: providerLink(p.requestId) });
  else await notifyMarket([row.request.clientId], { type: "proposal.message", title: `رد من مقدم الخدمة على ${n}`, body: body.slice(0, 200), link: `${clientLink(p.requestId)}/proposals/${p.id}` });
  refresh();
  return {};
}

/* ───────────── مقدم الخدمة: العروض ───────────── */

export type ProposalFormState = { errors?: Record<string, string>; saved?: "created" | "revised" };

export async function submitProposal(_prev: ProposalFormState, fd: FormData): Promise<ProposalFormState> {
  const user = await requireUser();
  const requestId = str(fd, "requestId", 40);
  const access = await providerRequestAccess(user, requestId);
  if (!access) return { errors: { form: "الطلب غير متاح لك." } };
  const { provider, row, proposal } = access;
  if (!provider.canPropose) return { errors: { form: "صلاحيتك في الشركة لا تسمح بتقديم العروض (المالك أو المدير أو مسؤول الطلبات)." } };
  if (!provider.live) return { errors: { form: "حسابك لا يستقبل طلبات حالياً (الحساب غير مفعّل أو استقبال الطلبات متوقف)." } };
  if (!OPEN_STATUSES.includes(row.request.status)) return { errors: { form: "الطلب لم يعد يستقبل عروضاً." } };
  if (!access.matches) return { errors: { form: "الطلب لم يعد مطابقاً لخدماتك أو موقعك." } };
  if (proposal && !["submitted", "revision_requested"].includes(proposal.status)) return { errors: { form: "لا يمكن تعديل هذا العرض في حالته الحالية." } };

  const e: Record<string, string> = {};
  const price = money(fd, "price");
  if (price === null || Number.isNaN(price) || (price as number) < 1000) e.price = "أدخل السعر بالدينار العراقي (1000 على الأقل).";
  const durationDays = intIn(fd, "durationDays", 1, 730);
  if (durationDays === null || Number.isNaN(durationDays)) e.durationDays = "أدخل المدة بالأيام (1 إلى 730).";
  const startDate = str(fd, "startDate", 12);
  if (startDate && (!DATE_RE.test(startDate) || startDate < today())) e.startDate = "تاريخ بدء غير صالح.";
  const deliveryDate = str(fd, "deliveryDate", 12);
  if (deliveryDate && (!DATE_RE.test(deliveryDate) || deliveryDate < (startDate || today()))) e.deliveryDate = "تاريخ التسليم يجب أن يكون بعد تاريخ البدء.";
  const description = str(fd, "description", 4000);
  if (description.length < 30) e.description = "صف العمل الذي ستنفذه (30 حرفاً على الأقل).";
  else if (description.length > 3000) e.description = "الحد الأقصى 3000 حرف.";
  const deliverables = str(fd, "deliverables", 2000)
    .split(/\n/)
    .map((s) => s.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, 30);
  if (!deliverables.length) e.deliverables = "اكتب المخرجات (سطر لكل مخرج).";
  const revisionsIncluded = intIn(fd, "revisionsIncluded", 0, 20);
  if (revisionsIncluded === null || Number.isNaN(revisionsIncluded)) e.revisionsIncluded = "عدد التعديلات المشمولة (0 إلى 20).";
  const deliveryFiles = str(fd, "deliveryFiles", 500);
  const exclusions = str(fd, "exclusions", 1500);
  const paymentTerms = str(fd, "paymentTerms", 1500);
  const notes = str(fd, "notes", 1500);
  if (Object.keys(e).length) return { errors: e };

  const terms: ProposalTerms = {
    price: price as number,
    durationDays: durationDays as number,
    startDate: startDate || null,
    deliveryDate: deliveryDate || null,
    description,
    deliverables,
    deliveryFiles,
    revisionsIncluded: revisionsIncluded as number,
    exclusions,
    paymentTerms,
    notes,
  };
  const db = await getDb();
  const r = row.request;
  const n = requestNumber(r.number);
  if (!proposal) {
    const commissionBp = await getCommissionRateBp();
    const [created] = await db
      .insert(schema.proposals)
      .values({ ...terms, requestId: r.id, providerType: provider.type, providerId: provider.id, submittedBy: user.id, commissionBp })
      .onConflictDoNothing()
      .returning({ id: schema.proposals.id });
    if (!created) return { errors: { form: "قدّمت عرضاً على هذا الطلب مسبقاً. حدّث الصفحة." } };
    await db.insert(schema.proposalVersions).values({ proposalId: created.id, version: 1, terms, createdBy: user.id });
    await refreshProposalCount(r.id);
    if (r.status === "published") await setRequestStatus(r, "receiving_proposals", user.id, "وصل أول عرض");
    await notifyMarket([r.clientId], { type: "proposal.new", title: `عرض جديد على طلبك ${n} من ${provider.name}`, body: r.title, link: `${clientLink(r.id)}/proposals/${created.id}` });
    await audit(user.id, "proposal.submitted", "proposal", created.id, { requestId: r.id, price: terms.price });
    refresh();
    return { saved: "created" };
  } else {
    const version = proposal.version + 1;
    await db
      .update(schema.proposals)
      .set({ ...terms, version, status: "submitted", submittedBy: user.id, updatedAt: new Date() })
      .where(eq(schema.proposals.id, proposal.id));
    await db.insert(schema.proposalVersions).values({ proposalId: proposal.id, version, terms, createdBy: user.id });
    await notifyMarket([r.clientId], { type: "proposal.revised", title: `عدّل ${provider.name} عرضه على طلبك ${n}`, body: `النسخة ${version}`, link: `${clientLink(r.id)}/proposals/${proposal.id}` });
    await audit(user.id, "proposal.revised", "proposal", proposal.id, { version, price: terms.price });
  }
  refresh();
  return { saved: "revised" };
}

export async function withdrawProposal(proposalId: string) {
  return run(async () => {
    const user = await requireUser();
    const db = await getDb();
    const [p] = await db.select().from(schema.proposals).where(eq(schema.proposals.id, proposalId)).limit(1);
    if (!p) throw new ActionError("العرض غير موجود.");
    const access = await providerRequestAccess(user, p.requestId);
    if (!access?.proposal || access.proposal.id !== p.id || !access.provider.canPropose) throw new ActionError("لا تملك صلاحية على هذا العرض.");
    if (!["submitted", "revision_requested"].includes(p.status)) throw new ActionError("لا يمكن سحب العرض في حالته الحالية.");
    await db.update(schema.proposals).set({ status: "withdrawn", decidedAt: new Date(), updatedAt: new Date() }).where(eq(schema.proposals.id, p.id));
    await refreshProposalCount(p.requestId);
    await notifyMarket([access.row.request.clientId], { type: "proposal.withdrawn", title: `سحب ${access.provider.name} عرضه على طلبك ${requestNumber(access.row.request.number)}`, link: clientLink(p.requestId) });
    await audit(user.id, "proposal.withdrawn", "proposal", p.id);
    refresh();
    return {};
  });
}

/* ───────────── الإدارة: المراجعة الأولية ───────────── */

export async function adminReviewRequest(input: { requestId: string; action: "publish" | "cancel"; note?: string }) {
  return run<{ notified?: number }>(async () => {
    const admin = await requireUser(["admin"]);
    const row = await getRequestRow(input.requestId);
    if (!row) throw new ActionError("الطلب غير موجود.");
    const r = row.request;
    const note = input.note?.trim().slice(0, 500) || null;
    if (input.action === "publish") {
      if (r.status !== "pending_review") throw new ActionError("الطلب ليس بانتظار المراجعة.");
      const notified = await publish(r, admin.id);
      await notifyMarket([r.clientId], { type: "market_request.published", title: `نُشر طلبك ${requestNumber(r.number)} لمقدمي الخدمة`, link: clientLink(r.id) });
      await audit(admin.id, "market_request.published_by_admin", "market_request", r.id, { notified });
      refresh();
      return { notified };
    }
    if (!CANCELLABLE_STATUSES.includes(r.status) || r.status === "draft") throw new ActionError("لا يمكن إلغاء الطلب في حالته الحالية.");
    if (!note) throw new ActionError("اكتب سبب الإلغاء؛ يظهر للعميل.");
    await setRequestStatus(r, "cancelled", admin.id, note, { cancelReason: note });
    const db = await getDb();
    const open = await db
      .update(schema.proposals)
      .set({ status: "not_selected", decidedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(schema.proposals.requestId, r.id), inArray(schema.proposals.status, ["submitted", "revision_requested"])))
      .returning({ type: schema.proposals.providerType, id: schema.proposals.providerId });
    for (const p of open) await notifyMarket(await providerUserIds(p.type, p.id), { type: "market_request.cancelled", title: `أُلغي الطلب ${requestNumber(r.number)} من إدارة المنصة`, link: providerLink(r.id) });
    await notifyMarket([r.clientId], { type: "market_request.cancelled", title: `ألغت إدارة المنصة طلبك ${requestNumber(r.number)}`, body: note, link: clientLink(r.id) });
    await audit(admin.id, "market_request.cancelled_by_admin", "market_request", r.id, { note });
    refresh();
    return {};
  });
}

export async function adminSetRequestReview(input: { required: boolean }) {
  return run(async () => {
    const admin = await requireUser(["admin"]);
    const db = await getDb();
    await db
      .insert(schema.platformSettings)
      .values({ key: "request_review_required", value: input.required, updatedBy: admin.id })
      .onConflictDoUpdate({ target: schema.platformSettings.key, set: { value: input.required, updatedBy: admin.id, updatedAt: new Date() } });
    await audit(admin.id, "settings.request_review_required", "platform_setting", null, { required: input.required });
    refresh();
    return {};
  });
}
