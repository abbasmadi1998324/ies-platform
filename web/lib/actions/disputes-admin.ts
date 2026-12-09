"use server";

import { refresh } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { ActionError } from "@/lib/requests/core";
import { audit } from "@/lib/audit";
import { run } from "./result";
import { getAgreement } from "@/lib/market/agreements";
import { getRequestRow, logRequestStatus, notifyMarket, requestNumber } from "@/lib/market/requests";
import { providerFollowerIds, recordWsEvent } from "@/lib/market/workspace";
import { ACTIVE_DISPUTE, RESOLUTION_LABELS, activeGrant, bumpCompleted, disputeNumber, getDispute, logAccess } from "@/lib/market/completion";

/**
 * إجراءات الإدارة على النزاعات. لا يوجد أي إجراء يعدّل أدلة الطرفين أو يحذفها:
 * الإدارة تطّلع (بعد تسجيل السبب)، وتضيف إفادتها، وتصدر القرار. كل خطوة تُسجَّل في سجل الاطلاع والتدقيق.
 */

const UUID_RE = /^[0-9a-f-]{36}$/i;

async function adminCtx(disputeId: unknown, needGrant = true) {
  const user = await requireUser(["admin"]);
  const idStr = String(disputeId ?? "");
  const d = UUID_RE.test(idStr) ? await getDispute(idStr) : null;
  if (!d) throw new ActionError("النزاع غير موجود.");
  const grant = needGrant ? await activeGrant(d.id, user.id) : null;
  if (needGrant && !grant) throw new ActionError("سجّل سبب الاطلاع أولاً.");
  return { user, d, grant };
}

/** فتح اطلاع استثنائي على أدلة النزاع: يُسجَّل الموظف والسبب والوقت والجهاز. صالح لساعتين */
export async function grantDisputeAccess(input: { disputeId: string; reason: string }) {
  return run(async () => {
    const { user, d } = await adminCtx(input.disputeId, false);
    const reason = String(input.reason ?? "").trim().slice(0, 1000);
    if (reason.length < 15) throw new ActionError("اكتب سبب الاطلاع بوضوح (15 حرفاً على الأقل).");
    await logAccess({ disputeId: d.id, adminId: user.id, action: "grant", reason });
    await audit(user.id, "dispute.access_granted", "dispute", d.id, { reason });
    refresh();
    return {};
  });
}

async function notifyParties(d: { requestId: string; workspaceId: string }, title: string) {
  const row = await getRequestRow(d.requestId);
  if (!row) return;
  const db = await getDb();
  const [ws] = await db.select().from(schema.workspaces).where(eq(schema.workspaces.id, d.workspaceId)).limit(1);
  const a = ws ? await getAgreement(ws.agreementId) : null;
  const t = `${title} — ${requestNumber(row.request.number)}`;
  await notifyMarket([row.request.clientId], { type: "dispute.admin_update", title: t, link: `/my-requests/${d.requestId}/workspace` });
  if (a) await notifyMarket(await providerFollowerIds(a.providerType, a.providerId), { type: "dispute.admin_update", title: t, link: `/provider/requests/${d.requestId}/workspace` });
}

export async function adminDisputeStatement(input: { disputeId: string; body: string }) {
  return run(async () => {
    const { user, d, grant } = await adminCtx(input.disputeId);
    if (!(ACTIVE_DISPUTE as readonly string[]).includes(d.status)) throw new ActionError("النزاع مغلق.");
    const body = String(input.body ?? "").trim().slice(0, 4000);
    if (body.length < 5) throw new ActionError("اكتب الإفادة.");
    const db = await getDb();
    const [m] = await db.insert(schema.disputeMessages).values({ disputeId: d.id, authorId: user.id, side: "admin", body }).returning({ id: schema.disputeMessages.id });
    // أول إفادة من الإدارة تنقل النزاع إلى «قيد المراجعة»
    await db.update(schema.disputes).set({ status: "under_review", updatedAt: new Date() }).where(and(eq(schema.disputes.id, d.id), eq(schema.disputes.status, "open")));
    await logAccess({ disputeId: d.id, adminId: user.id, action: "action", reason: grant!.reason, refId: m.id });
    await recordWsEvent({ workspaceId: d.workspaceId, requestId: d.requestId, action: "dispute_admin_statement", side: "admin", actorId: user.id, refId: m.id, note: disputeNumber(d.number) });
    await notifyParties(d, `إفادة من إدارة المنصة في ${disputeNumber(d.number)}`);
    await audit(user.id, "dispute.admin_statement", "dispute", d.id);
    refresh();
    return {};
  });
}

/**
 * قرار الإدارة. للنزاع: استئناف العمل (عودة الحالة السابقة) أو إكمال الطلب أو إلغاؤه. للشكوى: إغلاق.
 * القرار لا يغيّر أي دليل؛ يغيّر حالة النزاع والطلب فقط.
 */
export async function resolveDispute(input: { disputeId: string; resolution: string; note: string }) {
  return run(async () => {
    const { user, d, grant } = await adminCtx(input.disputeId);
    const note = String(input.note ?? "").trim().slice(0, 4000);
    if (note.length < 20) throw new ActionError("اكتب مسوّغات القرار (20 حرفاً على الأقل).");
    const allowed = d.kind === "dispute" ? ["continue", "complete", "cancel"] : ["none"];
    if (!allowed.includes(input.resolution)) throw new ActionError("القرار غير صالح لهذا النوع.");
    const resolution = input.resolution;
    const db = await getDb();
    const [ws] = await db.select().from(schema.workspaces).where(eq(schema.workspaces.id, d.workspaceId)).limit(1);
    const a = ws ? await getAgreement(ws.agreementId) : null;
    if (!ws || !a) throw new ActionError("مساحة العمل غير موجودة.");
    let to: string | null = null;
    await db.transaction(async (tx) => {
      const [u] = await tx
        .update(schema.disputes)
        .set({ status: "resolved", resolution, resolutionNote: note, resolvedBy: user.id, resolvedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(schema.disputes.id, d.id), inArray(schema.disputes.status, [...ACTIVE_DISPUTE])))
        .returning({ id: schema.disputes.id });
      if (!u) throw new ActionError("صدر قرار في هذا النزاع بالفعل.");
      if (d.kind !== "dispute") return;
      to = resolution === "continue" ? (d.previousRequestStatus ?? "in_progress") : resolution === "complete" ? "completed" : "cancelled";
      const [r] = await tx
        .update(schema.marketRequests)
        .set({ status: to as "completed", updatedAt: new Date(), ...(resolution === "cancel" ? { cancelReason: `قرار الإدارة في ${disputeNumber(d.number)}` } : {}) })
        .where(and(eq(schema.marketRequests.id, d.requestId), eq(schema.marketRequests.status, "disputed")))
        .returning({ id: schema.marketRequests.id });
      if (!r) throw new ActionError("الطلب ليس في حالة نزاع.");
      if (resolution === "complete") {
        await tx.update(schema.workspaces).set({ completedAt: new Date(), completedBy: user.id, updatedAt: new Date() }).where(eq(schema.workspaces.id, ws.id));
        await bumpCompleted(a.providerType, a.providerId, tx);
      }
    });
    if (to) await logRequestStatus(d.requestId, "disputed", to, user.id, `قرار الإدارة في ${disputeNumber(d.number)}: ${RESOLUTION_LABELS[resolution]}`);
    await logAccess({ disputeId: d.id, adminId: user.id, action: "action", reason: grant!.reason });
    await recordWsEvent({ workspaceId: d.workspaceId, requestId: d.requestId, action: "dispute_resolved", side: "admin", actorId: user.id, refId: d.id, note: `${disputeNumber(d.number)}: ${RESOLUTION_LABELS[resolution]}` });
    if (resolution === "complete") await recordWsEvent({ workspaceId: d.workspaceId, requestId: d.requestId, action: "completed", side: "admin", actorId: user.id, note: "اكتمل الطلب بقرار الإدارة" });
    await notifyParties(d, `صدر قرار الإدارة في ${disputeNumber(d.number)}: ${RESOLUTION_LABELS[resolution]}`);
    await audit(user.id, "dispute.resolved", "dispute", d.id, { resolution });
    refresh();
    return {};
  });
}
