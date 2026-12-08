"use server";

import { createHash } from "node:crypto";
import { refresh } from "next/cache";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { ActionError } from "@/lib/requests/core";
import { audit } from "@/lib/audit";
import { run } from "./result";
import { getRequestRow, logRequestStatus, notifyMarket, providerUserIds, requestNumber, type MarketRequest } from "@/lib/market/requests";
import {
  AGREEMENT_LOCKED_STATUSES,
  PRE_APPROVAL_STATUSES,
  agreementNumber,
  agreementParties,
  agreementRole,
  changedFields,
  getAgreement,
  hashTerms,
  parseTerms,
  recordEvent,
  versionOf,
  type Agreement,
  type AgreementVersion,
  type Side,
} from "@/lib/market/agreements";
import { renderAgreementHtml } from "@/lib/agreements/render";
import { generateContractPdf, PdfUnavailableError } from "@/lib/contracts/pdf";
import { putObject } from "@/lib/storage";
import { amendmentConflict, ensureWorkspace, getWorkspaceByRequest, syncStages, workspaceStages } from "@/lib/market/workspace";

export type AgreementFormState = { errors?: Record<string, string>; saved?: number };

const links = (requestId: string) => ({ client: `/my-requests/${requestId}/agreement`, provider: `/provider/requests/${requestId}/agreement` });

/** يحمّل الاتفاق ويتحقق أن المستخدم طرف فيه ومخوّل بالتصرف، وأن الطلب يسمح بالتعديل */
async function actor(agreementId: string) {
  const user = await requireUser();
  const a = await getAgreement(String(agreementId ?? ""));
  if (!a) throw new ActionError("الاتفاق غير موجود.");
  const role = await agreementRole(user, a);
  if (!role || role.side === "admin") throw new ActionError("ليست لديك صلاحية على هذا الاتفاق.");
  if (!role.canAct) throw new ActionError("دورك في الشركة لا يسمح بالموافقة على الاتفاقات. تواصل مع مدير الشركة.");
  if (!user.phoneVerified) throw new ActionError("وثّق رقم هاتفك أولاً من صفحة «حسابي» قبل التصرف في الاتفاق.");
  if (a.status === "cancelled") throw new ActionError("هذا الاتفاق ملغى.");
  const row = await getRequestRow(a.requestId);
  if (!row) throw new ActionError("الطلب غير موجود.");
  if (AGREEMENT_LOCKED_STATUSES.includes(row.request.status)) throw new ActionError("لا يمكن تعديل الاتفاق في حالة الطلب الحالية.");
  return { user, a, side: role.side as Side, row };
}

/** حالة الطلب قبل اعتماد أول نسخة تتبع موافقات النسخة الحالية */
async function syncRequestStatus(r: MarketRequest, to: MarketRequest["status"], actorId: string, note: string) {
  if (r.status === to || !PRE_APPROVAL_STATUSES.includes(r.status)) return;
  const db = await getDb();
  const [u] = await db
    .update(schema.marketRequests)
    .set({ status: to, updatedAt: new Date() })
    .where(and(eq(schema.marketRequests.id, r.id), inArray(schema.marketRequests.status, PRE_APPROVAL_STATUSES)))
    .returning({ id: schema.marketRequests.id });
  if (u) await logRequestStatus(r.id, r.status, to, actorId, note);
}

async function notifyOther(a: Agreement, from: Side, n: { type: string; title: string; body?: string }) {
  const l = links(a.requestId);
  if (from === "provider") await notifyMarket([a.clientId], { ...n, link: l.client });
  else await notifyMarket(await providerUserIds(a.providerType, a.providerId), { ...n, link: l.provider });
}

/** تعارض الشروط المقترحة مع مراحل بدأت في مساحة العمل (null = لا تعارض) */
async function executionConflict(a: Agreement, terms: AgreementVersion["terms"]) {
  const ws = await getWorkspaceByRequest(a.requestId);
  if (!ws) return null;
  const inForce = a.approvedVersion ? await versionOf(a.id, a.approvedVersion) : null;
  return amendmentConflict(await workspaceStages(ws.id), inForce?.terms ?? null, terms);
}

/* ───────────── اقتراح نسخة جديدة ───────────── */

export async function proposeAgreementVersion(_prev: AgreementFormState, fd: FormData): Promise<AgreementFormState> {
  const res = await run(async () => {
    const { user, a, side, row } = await actor(String(fd.get("agreementId") ?? ""));
    const { terms, errors } = parseTerms(fd);
    const changeNote = String(fd.get("changeNote") ?? "").trim().slice(0, 1000);
    if (changeNote.length < 5) errors.changeNote = "اكتب ما الذي عدّلته ولماذا (5 أحرف على الأقل).";
    if (Object.keys(errors).length) return { errors };

    const base = Number(fd.get("baseVersion"));
    if (base !== a.currentVersion) return { errors: { form: "صدرت نسخة أحدث أثناء تعديلك. أعد تحميل الصفحة وراجعها قبل اقتراح تعديل." } };
    const latest = await versionOf(a.id, a.currentVersion);
    if (!latest) throw new ActionError("الاتفاق غير مكتمل.");
    const termsHash = hashTerms(terms);
    if (latest.status === "pending" && latest.termsHash === termsHash) return { errors: { form: "لم تغيّر شيئاً في النسخة الحالية." } };
    if (a.approvedVersion) {
      const inForce = a.approvedVersion === latest.version ? latest : await versionOf(a.id, a.approvedVersion);
      if (inForce?.termsHash === termsHash) return { errors: { form: "النص مطابق للنسخة السارية — لا حاجة لنسخة جديدة." } };
    }

    // أثناء التنفيذ: لا مساس بالمراحل التي بدأت، والسعر مجمّد بعد بدء أول مرحلة
    const conflict = await executionConflict(a, terms);
    if (conflict) return { errors: { form: conflict } };

    const db = await getDb();
    const next = a.currentVersion + 1;
    // حجز رقم النسخة: يفشل إن سبقنا طرف آخر بنسخة
    const [bumped] = await db
      .update(schema.agreements)
      .set({ currentVersion: next, updatedAt: new Date() })
      .where(and(eq(schema.agreements.id, a.id), eq(schema.agreements.currentVersion, a.currentVersion)))
      .returning({ id: schema.agreements.id });
    if (!bumped) return { errors: { form: "صدرت نسخة أحدث أثناء تعديلك. أعد تحميل الصفحة." } };
    await db
      .update(schema.agreementVersions)
      .set({ status: "superseded" })
      .where(and(eq(schema.agreementVersions.agreementId, a.id), eq(schema.agreementVersions.status, "pending")));
    await db.insert(schema.agreementVersions).values({ agreementId: a.id, version: next, terms, termsHash, commissionBp: latest.commissionBp, proposedSide: side, proposedBy: user.id, changeNote });
    await recordEvent({ agreementId: a.id, version: next, action: "proposed", side, actorId: user.id, termsHash, note: changeNote });
    if (!a.approvedVersion) await syncRequestStatus(row.request, "awaiting_agreement", user.id, `نسخة جديدة من الاتفاق (${next})`);
    await notifyOther(a, side, {
      type: "agreement.proposed",
      title: `نسخة جديدة (${next}) من اتفاق الطلب ${requestNumber(row.request.number)}`,
      body: `${side === "client" ? "اقترح العميل" : "اقترح مقدم الخدمة"} تعديلاً: ${changeNote}`,
    });
    await audit(user.id, "agreement.proposed", "agreement", a.id, { version: next, side });
    refresh();
    return { saved: next };
  });
  return res.ok ? { errors: res.errors, saved: res.saved } : { errors: { form: res.error } };
}

/* ───────────── الموافقة ───────────── */

export async function approveAgreementVersion(input: { agreementId: string; version: number; termsHash: string; confirm: boolean }) {
  return run<{ inForce?: boolean }>(async () => {
    if (input.confirm !== true) throw new ActionError("أكّد أنك قرأت النسخة وتوافق عليها.");
    const { user, a, side, row } = await actor(input.agreementId);
    const v = await versionOf(a.id, Number(input.version));
    if (!v || v.status !== "pending" || v.version !== a.currentVersion) throw new ActionError("هذه النسخة لم تعد بانتظار الموافقة. أعد تحميل الصفحة.");
    if (v.termsHash !== input.termsHash) throw new ActionError("تغيّر نص النسخة منذ فتحت الصفحة. أعد تحميلها وراجعها.");
    // قد تبدأ مرحلة بعد اقتراح النسخة: يُعاد التحقق قبل تسجيل الموافقة
    const conflict = await executionConflict(a, v.terms);
    if (conflict) throw new ActionError(`لا يمكن اعتماد هذه النسخة: ${conflict}`);

    const db = await getDb();
    const V = schema.agreementVersions;
    const set = side === "client" ? { clientApprovedAt: new Date(), clientApprovedBy: user.id } : { providerApprovedAt: new Date(), providerApprovedBy: user.id };
    const [upd] = await db
      .update(V)
      .set(set)
      .where(and(eq(V.id, v.id), eq(V.status, "pending"), eq(V.termsHash, input.termsHash), isNull(side === "client" ? V.clientApprovedAt : V.providerApprovedAt)))
      .returning();
    if (!upd) throw new ActionError("سبق أن سجّلت موافقتك على هذه النسخة، أو تغيّرت حالتها.");
    await recordEvent({ agreementId: a.id, version: v.version, action: "approved", side, actorId: user.id, termsHash: v.termsHash });
    await audit(user.id, "agreement.approved", "agreement", a.id, { version: v.version, side, termsHash: v.termsHash });

    if (!(upd.clientApprovedAt && upd.providerApprovedAt)) {
      if (!a.approvedVersion) await syncRequestStatus(row.request, side === "client" ? "awaiting_provider_approval" : "awaiting_client_approval", user.id, `موافقة ${side === "client" ? "العميل" : "مقدم الخدمة"} على الاتفاق`);
      await notifyOther(a, side, {
        type: "agreement.approved_one",
        title: `${side === "client" ? "وافق العميل" : "وافق مقدم الخدمة"} على اتفاق الطلب ${requestNumber(row.request.number)}`,
        body: "بانتظار موافقتك على النسخة نفسها لتصبح سارية.",
      });
      refresh();
      return {};
    }

    // الطرفان وافقا: تصبح النسخة سارية (مرة واحدة فقط حتى مع التزامن)
    const [fin] = await db.update(V).set({ status: "approved", approvedAt: new Date() }).where(and(eq(V.id, v.id), eq(V.status, "pending"))).returning();
    if (!fin) {
      refresh();
      return { inForce: true };
    }
    const previous = a.approvedVersion;
    if (previous) await db.update(V).set({ status: "superseded" }).where(and(eq(V.agreementId, a.id), eq(V.version, previous)));
    await db.update(schema.agreements).set({ status: "approved", approvedVersion: v.version, approvedAt: new Date(), updatedAt: new Date() }).where(eq(schema.agreements.id, a.id));
    await recordEvent({ agreementId: a.id, version: v.version, action: "in_force", side: "system", termsHash: v.termsHash, note: previous ? `تحل محل النسخة ${previous}` : null });
    if (!previous) await syncRequestStatus(row.request, "awaiting_payment", user.id, "اعتمد الطرفان الاتفاق");
    // مساحة العمل: تُفتح عند أول اعتماد، وتُحدَّث مراحلها غير المبدوءة عند اعتماد تعديل لاحق
    const fresh = { ...a, status: "approved" as const, approvedVersion: v.version };
    if (previous) await syncStages(fresh, v.version);
    else await ensureWorkspace(fresh);
    const l = links(a.requestId);
    const title = `أصبح اتفاق الطلب ${requestNumber(row.request.number)} سارياً (النسخة ${v.version})`;
    await notifyMarket([a.clientId], { type: "agreement.in_force", title, link: l.client });
    await notifyMarket(await providerUserIds(a.providerType, a.providerId), { type: "agreement.in_force", title, link: l.provider });
    await createVersionPdf({ ...a, approvedVersion: v.version }, fin, user.id, side);
    refresh();
    return { inForce: true };
  });
}

/* ───────────── الرفض ───────────── */

export async function rejectAgreementVersion(input: { agreementId: string; version: number; reason: string }) {
  return run(async () => {
    const { user, a, side, row } = await actor(input.agreementId);
    const reason = String(input.reason ?? "").trim().slice(0, 1500);
    if (reason.length < 5) throw new ActionError("اكتب سبب الرفض ليعرف الطرف الآخر ما يجب تعديله.");
    const v = await versionOf(a.id, Number(input.version));
    if (!v || v.status !== "pending" || v.version !== a.currentVersion) throw new ActionError("هذه النسخة لم تعد بانتظار الموافقة.");
    const db = await getDb();
    const V = schema.agreementVersions;
    const [upd] = await db
      .update(V)
      .set({ status: "rejected", rejectedAt: new Date(), rejectedBy: user.id, rejectedSide: side, rejectReason: reason })
      .where(and(eq(V.id, v.id), eq(V.status, "pending")))
      .returning({ id: V.id });
    if (!upd) throw new ActionError("تغيّرت حالة النسخة. أعد تحميل الصفحة.");
    await recordEvent({ agreementId: a.id, version: v.version, action: "rejected", side, actorId: user.id, termsHash: v.termsHash, note: reason });
    if (!a.approvedVersion) await syncRequestStatus(row.request, "awaiting_agreement", user.id, "رُفضت نسخة الاتفاق");
    await notifyOther(a, side, {
      type: "agreement.rejected",
      title: `${side === "client" ? "رفض العميل" : "رفض مقدم الخدمة"} النسخة ${v.version} من اتفاق الطلب ${requestNumber(row.request.number)}`,
      body: reason,
    });
    await audit(user.id, "agreement.rejected", "agreement", a.id, { version: v.version, side });
    refresh();
    return {};
  });
}

/* ───────────── ملف PDF ───────────── */

async function createVersionPdf(a: Agreement, v: AgreementVersion, actorId: string, side: Side) {
  const db = await getDb();
  const V = schema.agreementVersions;
  try {
    const row = await getRequestRow(a.requestId);
    if (!row || !v.clientApprovedAt || !v.providerApprovedAt) throw new Error("بيانات ناقصة");
    const parties = await agreementParties(a);
    // ما عدّلته النسخة مقارنة بآخر نسخة سارية قبلها
    const [prev] = await db
      .select()
      .from(V)
      .where(and(eq(V.agreementId, a.id), inArray(V.status, ["approved", "superseded"]), isNull(V.rejectedAt)))
      .then((rows) => rows.filter((x) => x.version < v.version && x.approvedAt).sort((x, y) => y.version - x.version));
    const number = agreementNumber(a.number);
    const { pdf, pages } = await generateContractPdf(
      ({ fontCss }) =>
        renderAgreementHtml(
          {
            number,
            version: v.version,
            requestNumber: requestNumber(row.request.number),
            requestTitle: row.request.title,
            serviceName: row.serviceName,
            client: parties.client,
            provider: parties.provider,
            terms: v.terms,
            termsHash: v.termsHash,
            clientApprovedAt: v.clientApprovedAt!,
            providerApprovedAt: v.providerApprovedAt!,
            amends: prev ? { version: prev.version, changed: changedFields(prev.terms, v.terms) } : null,
          },
          { fontCss },
        ),
      `${number} — النسخة ${v.version}`,
      { footerLabel: "اتفاق رقم" },
    );
    const sha256 = createHash("sha256").update(pdf).digest("hex");
    const key = `agreements/${a.id}/v${v.version}-${sha256.slice(0, 12)}.pdf`;
    await putObject(key, pdf, "application/pdf");
    await db.update(V).set({ pdfKey: key, pdfSha256: sha256, pdfPages: pages, pdfSize: pdf.byteLength, pdfError: null }).where(eq(V.id, v.id));
    await recordEvent({ agreementId: a.id, version: v.version, action: "pdf_generated", side: "system", actorId, note: `${pages} صفحة` });
    return true;
  } catch (e) {
    const msg = e instanceof PdfUnavailableError ? "توليد PDF غير مفعّل على الخادم (CHROMIUM_PATH)." : "تعذّر توليد الملف.";
    if (!(e instanceof PdfUnavailableError)) console.error("[agreement pdf]", e);
    await db.update(V).set({ pdfError: msg }).where(eq(V.id, v.id));
    await recordEvent({ agreementId: a.id, version: v.version, action: "pdf_failed", side: "system", actorId, note: `${msg} (${side === "client" ? "العميل" : "مقدم الخدمة"})` });
    return false;
  }
}

/** إعادة محاولة إنشاء ملف PDF لنسخة معتمدة تعذّر إنشاء ملفها */
export async function regenerateAgreementPdf(input: { agreementId: string; version: number }) {
  return run(async () => {
    const user = await requireUser();
    const a = await getAgreement(String(input.agreementId ?? ""));
    if (!a) throw new ActionError("الاتفاق غير موجود.");
    const role = await agreementRole(user, a);
    if (!role || role.side === "admin") throw new ActionError("ليست لديك صلاحية على هذا الاتفاق.");
    const v = await versionOf(a.id, Number(input.version));
    if (!v || !v.approvedAt) throw new ActionError("الملف يُنشأ للنسخ المعتمدة فقط.");
    if (v.pdfKey) throw new ActionError("الملف موجود مسبقاً.");
    const ok = await createVersionPdf(a, v, user.id, role.side);
    refresh();
    if (!ok) throw new ActionError("تعذّر إنشاء الملف الآن. حاول لاحقاً أو تواصل مع إدارة المنصة.");
    return {};
  });
}
