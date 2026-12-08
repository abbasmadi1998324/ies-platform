import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { AgreementMilestone, AgreementTerms } from "@/lib/db/agreement-schema";
import type { CurrentUser } from "@/lib/auth/session";
import { clientIp } from "@/lib/auth/session";
import { getRequestRow, providerIdentity, type MarketRequest, type Proposal } from "@/lib/market/requests";
import { normalizeDigits } from "@/lib/forms/validate";

/**
 * الاتفاق: منطق مشترك بين الصفحات والإجراءات.
 * الصلاحيات: العميل صاحب الطلب، ومقدم الخدمة صاحب العرض المختار (المهندس نفسه أو أعضاء الشركة المخوّلون)، والإدارة للاطلاع فقط.
 */

export type Agreement = typeof schema.agreements.$inferSelect;
export type AgreementVersion = typeof schema.agreementVersions.$inferSelect;
export type AgreementEvent = typeof schema.agreementEvents.$inferSelect;
export type Side = "client" | "provider";

export const agreementNumber = (n: number) => `AG-${String(n).padStart(5, "0")}`;

export const VERSION_STATUS_LABELS: Record<AgreementVersion["status"], string> = {
  pending: "بانتظار موافقة الطرفين",
  approved: "معتمدة من الطرفين",
  rejected: "مرفوضة",
  superseded: "استُبدلت بنسخة أحدث",
};

export const EVENT_LABELS: Record<string, string> = {
  created: "أُنشئ الاتفاق من العرض المختار",
  proposed: "اقتُرحت نسخة جديدة",
  approved: "موافقة",
  rejected: "رفض النسخة",
  in_force: "أصبحت النسخة سارية بموافقة الطرفين",
  pdf_generated: "أُنشئ ملف PDF",
  pdf_failed: "تعذّر إنشاء ملف PDF",
  pdf_downloaded: "تنزيل ملف PDF",
};

export const SIDE_LABELS: Record<string, string> = { client: "العميل", provider: "مقدم الخدمة", system: "المنصة", admin: "الإدارة" };

/** حالات الطلب التي يُسمح فيها بتعديل الاتفاق (اقتراح نسخة أو الموافقة عليها) */
export const AGREEMENT_LOCKED_STATUSES: MarketRequest["status"][] = ["completed", "cancelled", "disputed"];
/** حالات ما قبل اعتماد أول نسخة — حالة الطلب تتبع موافقات النسخة */
export const PRE_APPROVAL_STATUSES: MarketRequest["status"][] = ["awaiting_agreement", "awaiting_client_approval", "awaiting_provider_approval"];

/* ───────────── البصمة والشروط ───────────── */

/** ترتيب ثابت للمفاتيح حتى تكون البصمة واحدة للنص نفسه */
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canonical((v as Record<string, unknown>)[k])]));
  return v;
}
export const hashTerms = (t: AgreementTerms) => createHash("sha256").update(JSON.stringify(canonical(t))).digest("hex");

export function termsFromProposal(p: Proposal): AgreementTerms {
  return {
    scope: p.description,
    price: p.price,
    durationDays: p.durationDays,
    startDate: p.startDate,
    deliveryDate: p.deliveryDate,
    deliverables: p.deliverables,
    deliveryFiles: p.deliveryFiles,
    revisionsIncluded: p.revisionsIncluded,
    exclusions: p.exclusions,
    paymentTerms: p.paymentTerms,
    milestones: [],
    notes: p.notes,
  };
}

export const MAX_MILESTONES = 8;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** قراءة الشروط من نموذج «اقتراح نسخة» والتحقق منها */
export function parseTerms(fd: FormData): { terms: AgreementTerms; errors: Record<string, string> } {
  const s = (k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);
  const num = (k: string) => {
    const v = normalizeDigits(s(k, 30)).replace(/[,،٬\s]/g, "");
    return v ? Number(v) : NaN;
  };
  const errors: Record<string, string> = {};
  const scope = s("scope", 8000);
  if (scope.length < 20) errors.scope = "صف نطاق العمل بوضوح (20 حرفاً على الأقل).";
  const price = num("price");
  if (!(Number.isSafeInteger(price) && price > 0 && price <= 1e12)) errors.price = "أدخل السعر بالدينار (رقم صحيح أكبر من صفر).";
  const durationDays = num("durationDays");
  if (!(Number.isInteger(durationDays) && durationDays >= 1 && durationDays <= 3650)) errors.durationDays = "أدخل المدة بالأيام (1 إلى 3650).";
  const startDate = s("startDate", 10) || null;
  const deliveryDate = s("deliveryDate", 10) || null;
  if (startDate && !DATE_RE.test(startDate)) errors.startDate = "تاريخ غير صحيح.";
  if (deliveryDate && !DATE_RE.test(deliveryDate)) errors.deliveryDate = "تاريخ غير صحيح.";
  if (startDate && deliveryDate && DATE_RE.test(startDate) && DATE_RE.test(deliveryDate) && deliveryDate < startDate) errors.deliveryDate = "تاريخ التسليم قبل تاريخ البدء.";
  const deliverables = s("deliverables", 10000)
    .split(/\r?\n/)
    .map((x) => x.trim().slice(0, 300))
    .filter(Boolean);
  if (!deliverables.length) errors.deliverables = "اذكر مخرجاً واحداً على الأقل (سطر لكل مخرج).";
  if (deliverables.length > 30) errors.deliverables = "الحد 30 مخرجاً.";
  const revisionsIncluded = num("revisionsIncluded");
  if (!(Number.isInteger(revisionsIncluded) && revisionsIncluded >= 0 && revisionsIncluded <= 50)) errors.revisionsIncluded = "عدد التعديلات من 0 إلى 50.";

  const milestones: AgreementMilestone[] = [];
  for (let i = 0; i < MAX_MILESTONES; i++) {
    const title = s(`m${i}_title`, 200);
    const pctRaw = normalizeDigits(s(`m${i}_percent`, 5));
    if (!title && !pctRaw) continue;
    const percent = Number(pctRaw);
    if (!title || !(Number.isInteger(percent) && percent >= 1 && percent <= 100)) {
      errors.milestones = "لكل مرحلة عنوان ونسبة صحيحة من 1 إلى 100.";
      continue;
    }
    milestones.push({ title, percent });
  }
  if (!errors.milestones && milestones.length && milestones.reduce((a, m) => a + m.percent, 0) !== 100) errors.milestones = "مجموع نسب المراحل يجب أن يكون 100%.";

  return {
    terms: {
      scope,
      price: Number.isFinite(price) ? price : 0,
      durationDays: Number.isFinite(durationDays) ? durationDays : 0,
      startDate,
      deliveryDate,
      deliverables,
      deliveryFiles: s("deliveryFiles", 1000),
      revisionsIncluded: Number.isFinite(revisionsIncluded) ? revisionsIncluded : 0,
      exclusions: s("exclusions", 3000),
      paymentTerms: s("paymentTerms", 3000),
      milestones,
      notes: s("notes", 3000),
    },
    errors,
  };
}

/** أسماء الحقول التي تغيرت بين نسختين (لعرض الفرق) */
export const TERM_LABELS: Record<keyof AgreementTerms, string> = {
  scope: "نطاق العمل",
  price: "السعر",
  durationDays: "المدة",
  startDate: "تاريخ البدء",
  deliveryDate: "تاريخ التسليم",
  deliverables: "المخرجات",
  deliveryFiles: "ملفات التسليم",
  revisionsIncluded: "التعديلات المشمولة",
  exclusions: "ما لا يشمله الاتفاق",
  paymentTerms: "شروط الدفع",
  milestones: "مراحل التنفيذ",
  notes: "ملاحظات",
};
export function changedFields(a: AgreementTerms | null, b: AgreementTerms): string[] {
  if (!a) return [];
  return (Object.keys(TERM_LABELS) as (keyof AgreementTerms)[]).filter((k) => JSON.stringify(canonical(a[k])) !== JSON.stringify(canonical(b[k]))).map((k) => TERM_LABELS[k]);
}

/* ───────────── الصلاحيات والاستعلام ───────────── */

export async function getAgreementByRequest(requestId: string) {
  const db = await getDb();
  const [a] = await db.select().from(schema.agreements).where(eq(schema.agreements.requestId, requestId)).limit(1);
  return a ?? null;
}

export async function getAgreement(id: string) {
  const db = await getDb();
  const [a] = await db.select().from(schema.agreements).where(eq(schema.agreements.id, id)).limit(1);
  return a ?? null;
}

export async function agreementVersions(agreementId: string) {
  const db = await getDb();
  return db.select().from(schema.agreementVersions).where(eq(schema.agreementVersions.agreementId, agreementId)).orderBy(desc(schema.agreementVersions.version));
}

export async function agreementEvents(agreementId: string) {
  const db = await getDb();
  return db
    .select({ e: schema.agreementEvents, actor: schema.users.fullName })
    .from(schema.agreementEvents)
    .leftJoin(schema.users, eq(schema.users.id, schema.agreementEvents.actorId))
    .where(eq(schema.agreementEvents.agreementId, agreementId))
    .orderBy(asc(schema.agreementEvents.createdAt));
}

/**
 * دور المستخدم في اتفاق: client | provider (canAct: يملك صلاحية الموافقة) | admin (اطلاع) | null.
 * مقدم الخدمة الموقوف أو المحظور يفقد الوصول.
 */
export async function agreementRole(user: CurrentUser, a: Pick<Agreement, "clientId" | "providerType" | "providerId">): Promise<{ side: Side | "admin"; canAct: boolean } | null> {
  if (a.clientId === user.id) return { side: "client", canAct: true };
  const p = await providerIdentity(user);
  if (p && p.type === a.providerType && p.id === a.providerId) {
    if (p.status === "suspended" || p.status === "banned") return null;
    // الموافقة على الاتفاق: المهندس نفسه، أو المالك والمدير في الشركة (مسؤول الطلبات ومدير المشروع: اطلاع)
    return { side: "provider", canAct: p.type === "engineer" || ["owner", "manager"].includes(p.companyRole ?? "") };
  }
  if (user.role === "admin" && user.phone) return { side: "admin", canAct: false };
  return null;
}

/** اسما الطرفين كما يظهران في الاتفاق */
export async function agreementParties(a: Agreement) {
  const db = await getDb();
  const [client] = await db.select({ name: schema.users.fullName, governorate: schema.users.governorate }).from(schema.users).where(eq(schema.users.id, a.clientId)).limit(1);
  let provider: { name: string; kind: string } = { name: "—", kind: a.providerType === "company" ? "شركة / مكتب هندسي" : "مهندس" };
  if (a.providerType === "engineer") {
    const [e] = await db.select({ name: schema.engineerProfiles.displayName }).from(schema.engineerProfiles).where(eq(schema.engineerProfiles.userId, a.providerId)).limit(1);
    if (e) provider = { ...provider, name: e.name };
  } else {
    const [c] = await db.select({ name: schema.companyProfiles.name }).from(schema.companyProfiles).where(eq(schema.companyProfiles.id, a.providerId)).limit(1);
    if (c) provider = { ...provider, name: c.name };
  }
  return { client: { name: client?.name?.trim() || "العميل", governorate: client?.governorate ?? null }, provider };
}

/* ───────────── الإنشاء والسجل ───────────── */

export async function recordEvent(e: { agreementId: string; version?: number | null; action: string; side: string; actorId?: string | null; termsHash?: string | null; note?: string | null }) {
  const db = await getDb();
  let ip: string | null = null;
  let ua: string | null = null;
  try {
    ip = await clientIp();
    ua = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
  } catch {
    // خارج سياق طلب (اختبارات) — يُسجَّل الحدث بلا جهاز
  }
  await db.insert(schema.agreementEvents).values({ agreementId: e.agreementId, version: e.version ?? null, action: e.action, side: e.side, actorId: e.actorId ?? null, termsHash: e.termsHash ?? null, note: e.note ?? null, ip, userAgent: ua });
}

/**
 * ينشئ الاتفاق (النسخة 1 من العرض المختار) إن لم يكن موجوداً. آمن عند التكرار والتزامن.
 * يُستدعى عند قبول العرض، وعند فتح صفحة الاتفاق لطلبات اختيرت عروضها قبل تفعيل هذه الميزة.
 */
export async function ensureAgreement(requestId: string): Promise<Agreement | null> {
  const existing = await getAgreementByRequest(requestId);
  if (existing) return existing;
  const row = await getRequestRow(requestId);
  const r = row?.request;
  if (!r?.acceptedProposalId || r.status === "cancelled") return null;
  const db = await getDb();
  const [p] = await db.select().from(schema.proposals).where(eq(schema.proposals.id, r.acceptedProposalId)).limit(1);
  if (!p) return null;
  const [a] = await db
    .insert(schema.agreements)
    .values({ requestId: r.id, proposalId: p.id, clientId: r.clientId, providerType: p.providerType, providerId: p.providerId })
    .onConflictDoNothing()
    .returning();
  if (!a) return getAgreementByRequest(requestId);
  const terms = termsFromProposal(p);
  const termsHash = hashTerms(terms);
  await db.insert(schema.agreementVersions).values({ agreementId: a.id, version: 1, terms, termsHash, commissionBp: p.commissionBp, proposedSide: "system" });
  await recordEvent({ agreementId: a.id, version: 1, action: "created", side: "system", termsHash, note: `من العرض المختار (نسخة العرض ${p.version})` });
  return a;
}

export async function versionOf(agreementId: string, version: number) {
  const db = await getDb();
  const [v] = await db
    .select()
    .from(schema.agreementVersions)
    .where(and(eq(schema.agreementVersions.agreementId, agreementId), eq(schema.agreementVersions.version, version)))
    .limit(1);
  return v ?? null;
}
