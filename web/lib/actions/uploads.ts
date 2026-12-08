"use server";

import { randomUUID } from "node:crypto";
import { and, count, eq, gt, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { getOrCreateGuest } from "@/lib/auth/guest";
import { otpRequired } from "@/lib/auth/mode";
import { ActionError } from "@/lib/requests/core";
import { createUploadTarget, storageDriver, type UploadTarget } from "@/lib/storage";
import { checkStored, deleteObject, issueTicket, readTicket } from "@/lib/storage/direct";
import { matchSpec } from "@/lib/storage/file-kinds";
import { FILE_STATUSES, getRequestRow } from "@/lib/market/requests";
import { DOC_KINDS, providerContext } from "@/lib/market/provider-account";
import { MAX_PLANS_PER_DAY, PLAN_MAX_MB, planSpec } from "@/lib/takeoff/plans";
import { audit } from "@/lib/audit";
import { run } from "./result";

/**
 * الرفع المباشر إلى التخزين بروابط موقّعة مؤقتة (انظر lib/storage/direct.ts).
 * كل غرض له مرحلتان: start (تحقق + رابط + تذكرة) و finish (فحص الملف المخزّن ثم التسجيل).
 * التحقق نفسه الذي كانت تجريه مسارات الرفع عبر الخادم، مع فحص إضافي للحجم الفعلي بعد الرفع.
 */

type Started = { target: UploadTarget; ticket: string };
const cleanName = (n: string, fallback: string) => String(n ?? "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 180) || fallback;
const assertStorage = () => {
  if (storageDriver() === "none") throw new ActionError("خدمة تخزين الملفات غير مفعّلة حالياً.");
};

/* ───────────── ملفات طلبات السوق ───────────── */

const MARKET_MAX_FILES = 20;
const MARKET_KINDS = ["drawing", "image", "sheet", "doc"] as const;

async function marketOwned(requestId: string) {
  const user = await getCurrentUser();
  if (!user) throw new ActionError("انتهت الجلسة. افتح الطلب من جديد.");
  const row = await getRequestRow(requestId);
  if (!row || row.request.clientId !== user.id) throw new ActionError("الطلب غير موجود.");
  if (!FILE_STATUSES.includes(row.request.status)) throw new ActionError("لا يمكن إضافة ملفات للطلب في حالته الحالية.");
  const db = await getDb();
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.marketRequestFiles)
    .where(and(eq(schema.marketRequestFiles.requestId, requestId), isNull(schema.marketRequestFiles.archivedAt)));
  if (n >= MARKET_MAX_FILES) throw new ActionError(`الحد الأقصى ${MARKET_MAX_FILES} ملفاً للطلب.`);
  return user;
}

export async function startMarketFileUpload(input: { requestId: string; name: string; size: number }) {
  return run<Started>(async () => {
    assertStorage();
    const user = await marketOwned(String(input.requestId));
    const name = cleanName(input.name, "file");
    const match = matchSpec([...MARKET_KINDS], name);
    if (!match) throw new ActionError("صيغة غير مدعومة. المقبول: PDF، DWG، DXF، صور، Excel، Word.");
    if (!Number.isFinite(input.size) || input.size <= 0) throw new ActionError("الملف فارغ.");
    if (input.size > match.maxBytes) throw new ActionError(`حجم الملف أكبر من المسموح (${Math.round(match.maxBytes / 1048576)} ميغابايت).`);
    const key = `market-requests/${input.requestId}/${randomUUID()}.${match.spec.ext}`;
    const target = await createUploadTarget(key, match.spec.mime, match.maxBytes);
    return { target, ticket: issueTicket({ scope: "market_request", userId: user.id, owner: input.requestId, key, name, mime: match.spec.mime, maxBytes: match.maxBytes }) };
  });
}

export async function finishMarketFileUpload(ticket: string) {
  return run<{ id: string }>(async () => {
    const me = await getCurrentUser();
    const t = me && readTicket(ticket, "market_request", me.id);
    if (!t) throw new ActionError("انتهت صلاحية عملية الرفع. أعد رفع الملف.");
    const user = await marketOwned(t.owner).catch(async (e) => {
      await deleteObject(t.key);
      throw e;
    });
    const match = matchSpec([...MARKET_KINDS], t.name);
    const { reason, size } = await checkStored(t.key, t.maxBytes, match?.spec.magic);
    if (reason || !match) {
      await deleteObject(t.key);
      throw new ActionError(reason ?? "صيغة غير مدعومة.");
    }
    const db = await getDb();
    const [f] = await db
      .insert(schema.marketRequestFiles)
      .values({ requestId: t.owner, fileName: t.name, storageKey: t.key, mime: t.mime, size, uploadedBy: user.id })
      .returning({ id: schema.marketRequestFiles.id });
    await audit(user.id, "market_request.file_uploaded", "market_request_file", f.id, { requestId: t.owner, size, direct: true });
    return { id: f.id };
  });
}

/* ───────────── وثائق تحقق مقدمي الخدمة (خاصة) ───────────── */

const DOC_MAX_MB = 10;
const DOC_MAX = 15;
const DOC_TYPES = [
  { ext: "pdf", mime: "application/pdf", magic: (b: Uint8Array) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 },
  { ext: "png", mime: "image/png", magic: (b: Uint8Array) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { ext: "jpg", mime: "image/jpeg", magic: (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: "jpeg", mime: "image/jpeg", magic: (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
];
const docSpec = (name: string) => DOC_TYPES.find((t) => t.ext === (name.split(".").pop()?.toLowerCase() ?? ""));

async function docOwner() {
  const user = await getCurrentUser();
  if (!user?.phone) throw new ActionError("سجّل الدخول أولاً.");
  const ctx = await providerContext(user);
  if (ctx.kind === "none") throw new ActionError("أكمل إنشاء ملف مقدم الخدمة أولاً.");
  if (!ctx.canEdit) throw new ActionError("صلاحيتك لا تسمح برفع الوثائق.");
  const ownerType = ctx.kind;
  const ownerId = ctx.kind === "engineer" ? user.id : ctx.companyId;
  const db = await getDb();
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.verificationDocuments)
    .where(and(eq(schema.verificationDocuments.ownerType, ownerType), eq(schema.verificationDocuments.ownerId, ownerId), isNull(schema.verificationDocuments.archivedAt)));
  if (n >= DOC_MAX) throw new ActionError("وصلت إلى الحد الأقصى لعدد الوثائق. أخفِ وثيقة قديمة أولاً.");
  return { user, ownerType, ownerId };
}

export async function startProviderDocUpload(input: { kind: string; name: string; size: number }) {
  return run<Started>(async () => {
    assertStorage();
    const { user, ownerType, ownerId } = await docOwner();
    if (!(input.kind in DOC_KINDS[ownerType])) throw new ActionError("اختر نوع الوثيقة.");
    const name = cleanName(input.name, "document");
    const spec = docSpec(name);
    if (!spec) throw new ActionError("ارفع ملف PDF أو صورة JPG/PNG.");
    if (!Number.isFinite(input.size) || input.size <= 0) throw new ActionError("الملف فارغ.");
    if (input.size > DOC_MAX_MB * 1048576) throw new ActionError(`حجم الملف أكبر من ${DOC_MAX_MB} ميغابايت.`);
    const key = `verification/${ownerType}/${ownerId}/${randomUUID()}.${spec.ext}`;
    const target = await createUploadTarget(key, spec.mime, DOC_MAX_MB * 1048576);
    return { target, ticket: issueTicket({ scope: "provider_document", userId: user.id, owner: `${ownerType}:${ownerId}`, key, name, mime: spec.mime, maxBytes: DOC_MAX_MB * 1048576, extra: input.kind }) };
  });
}

export async function finishProviderDocUpload(ticket: string) {
  return run<{ id: string }>(async () => {
    const me = await getCurrentUser();
    const t = me && readTicket(ticket, "provider_document", me.id);
    if (!t) throw new ActionError("انتهت صلاحية عملية الرفع. أعد رفع الملف.");
    const ctx = await docOwner().catch(async (e) => {
      await deleteObject(t.key);
      throw e;
    });
    // الصلاحية لنفس الجهة التي صدرت لها التذكرة
    if (`${ctx.ownerType}:${ctx.ownerId}` !== t.owner || !t.extra || !(t.extra in DOC_KINDS[ctx.ownerType])) {
      await deleteObject(t.key);
      throw new ActionError("غير مصرح.");
    }
    const spec = docSpec(t.name);
    const { reason, size } = await checkStored(t.key, t.maxBytes, spec?.magic);
    if (reason || !spec) {
      await deleteObject(t.key);
      throw new ActionError(reason ?? "ارفع ملف PDF أو صورة JPG/PNG.");
    }
    const db = await getDb();
    const [row] = await db
      .insert(schema.verificationDocuments)
      .values({ ownerType: ctx.ownerType, ownerId: ctx.ownerId, kind: t.extra, fileName: t.name, storageKey: t.key, mime: t.mime, size, uploadedBy: ctx.user.id })
      .returning({ id: schema.verificationDocuments.id });
    await audit(ctx.user.id, "provider.document_uploaded", "verification_document", row.id, { kind: t.extra, size, direct: true });
    return { id: row.id };
  });
}

/* ───────────── مخطط الحصر (حصر كميات بمخططات محدودة) ───────────── */

async function planUser() {
  const user = (await getCurrentUser()) ?? (otpRequired() ? null : await getOrCreateGuest());
  if (!user) throw new ActionError("سجّل الدخول برقم هاتفك لرفع المخطط.");
  const db = await getDb();
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.takeoffPlans)
    .where(and(eq(schema.takeoffPlans.ownerId, user.id), gt(schema.takeoffPlans.createdAt, new Date(Date.now() - 24 * 3600 * 1000))));
  if (n >= MAX_PLANS_PER_DAY) throw new ActionError("وصلت إلى الحد اليومي لرفع المخططات. حاول غداً.");
  return user;
}

export async function startPlanUpload(input: { name: string; size: number }) {
  return run<Started>(async () => {
    assertStorage();
    const user = await planUser();
    const name = cleanName(input.name, "plan");
    const spec = planSpec(name);
    if (!spec) throw new ActionError("صيغة غير مقبولة. ارفع PDF أو صورة (JPG، PNG، WEBP) أو DWG/DXF.");
    if (!Number.isFinite(input.size) || input.size <= 0) throw new ActionError("الملف فارغ.");
    if (input.size > PLAN_MAX_MB * 1048576) throw new ActionError(`حجم الملف أكبر من ${PLAN_MAX_MB} ميغابايت.`);
    const key = `takeoff-plans/${user.id}/${randomUUID()}.${spec.ext}`;
    const target = await createUploadTarget(key, spec.mime, PLAN_MAX_MB * 1048576);
    return { target, ticket: issueTicket({ scope: "takeoff_plan", userId: user.id, owner: user.id, key, name, mime: spec.mime, maxBytes: PLAN_MAX_MB * 1048576 }) };
  });
}

export async function finishPlanUpload(ticket: string) {
  return run<{ id: string; name: string; size: number; kind: string }>(async () => {
    const me = await getCurrentUser();
    const t = me && readTicket(ticket, "takeoff_plan", me.id);
    if (!t) throw new ActionError("انتهت صلاحية عملية الرفع. أعد رفع الملف.");
    // الحد اليومي يُعاد فحصه عند التسجيل (عدة تذاكر متوازية لا تتجاوزه)
    await planUser().catch(async (e) => {
      await deleteObject(t.key);
      throw e;
    });
    const spec = planSpec(t.name);
    const { reason, size } = await checkStored(t.key, t.maxBytes, spec?.magic);
    if (reason || !spec) {
      await deleteObject(t.key);
      throw new ActionError(reason === "محتوى الملف لا يطابق صيغته." ? "محتوى الملف لا يطابق صيغته. تأكد من أن الملف مخطط سليم." : (reason ?? "صيغة غير مقبولة."));
    }
    const db = await getDb();
    const [row] = await db
      .insert(schema.takeoffPlans)
      .values({ ownerId: me!.id, fileName: t.name, mime: t.mime, size, storageKey: t.key })
      .returning({ id: schema.takeoffPlans.id });
    await audit(me!.id, "takeoff.plan_uploaded", "takeoff_plan", row.id, { size, kind: spec.kind, direct: true });
    return { id: row.id, name: t.name, size, kind: spec.kind };
  });
}
