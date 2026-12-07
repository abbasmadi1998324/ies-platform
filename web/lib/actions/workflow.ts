"use server";

import { and, desc, eq, isNull, or } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { ActionError, adminIds, loadRequest, logEvent, notify, requestLabel, transition } from "@/lib/requests/core";
import { REVIEW_STARTED } from "@/lib/requests/design-stages";
import { normalizeDigits } from "@/lib/forms/validate";
import { audit } from "@/lib/audit";
import { fmtDate, fmtIqd } from "@/lib/format";
import { run } from "./result";

async function actor(roles?: CurrentUser["role"][]) {
  const user = await getCurrentUser();
  if (!user) throw new ActionError("انتهت الجلسة. سجّل الدخول مجدداً.");
  if (roles && !roles.includes(user.role)) throw new ActionError("غير مصرح");
  return user;
}

const num = (v: unknown) => Number(normalizeDigits(String(v ?? "")).replace(/[,،٬\s]/g, ""));

/* ───────────── الإدارة ───────────── */

/** طلب استكمال بيانات أو مرفقات */
export async function requestInfo(requestId: string, message: string) {
  return run(async () => {
    const user = await actor(["admin"]);
    const req = await loadRequest(user, requestId);
    if (message.trim().length < 10) throw new ActionError("وضّح للعميل ما المطلوب استكماله (10 أحرف على الأقل).");
    await transition(user, req, "info_required", { message: message.trim() });
    refresh();
    return {};
  });
}

/** بدء مراجعة الطلب (طلبات التصميم): يسجّل مرحلة «قيد المراجعة» للزبون دون تغيير الحالة الداخلية */
export async function startReview(requestId: string) {
  return run(async () => {
    const user = await actor(["admin"]);
    const req = await loadRequest(user, requestId);
    if (req.status !== "pending_screening") throw new ActionError("يمكن بدء المراجعة للطلبات الجديدة فقط.");
    const db = await getDb();
    const [already] = await db
      .select({ id: schema.requestEvents.id })
      .from(schema.requestEvents)
      .where(and(eq(schema.requestEvents.requestId, req.id), eq(schema.requestEvents.type, REVIEW_STARTED)))
      .limit(1);
    if (already) return {};
    await logEvent(user, req.id, REVIEW_STARTED, "بدأ فريق المنصة مراجعة الطلب");
    await notify([req.clientId], { type: "request.review_started", title: `${requestLabel(req)}: قيد المراجعة`, body: "بدأ فريق المنصة مراجعة طلبك، وسنتواصل معك قريباً.", requestId: req.id });
    await audit(user.id, "request.review_started", "service_request", req.id);
    refresh();
    return {};
  });
}

/** إرسال عرض سعر للعميل */
export async function sendQuote(requestId: string, input: { amount: string; durationDays: string; note: string; validDays: string }) {
  return run(async () => {
    const user = await actor(["admin"]);
    let req = await loadRequest(user, requestId);
    if (!["pending_screening", "pending_quote"].includes(req.status)) throw new ActionError("لا يمكن إرسال عرض سعر في حالة الطلب الحالية.");
    const amount = num(input.amount);
    const durationDays = num(input.durationDays);
    const validDays = num(input.validDays || "7");
    if (!Number.isInteger(amount) || amount <= 0) throw new ActionError("أدخل مبلغاً صحيحاً بالدينار العراقي.");
    if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 3650) throw new ActionError("أدخل مدة إنجاز صحيحة بالأيام.");
    if (!Number.isInteger(validDays) || validDays < 1 || validDays > 90) throw new ActionError("صلاحية العرض بين 1 و90 يوماً.");

    if (req.status === "pending_screening") {
      req = await transition(user, req, "pending_quote", { message: "اكتمل فحص الطلب وبدأ إعداد عرض السعر", visibleToClient: false });
    }
    const db = await getDb();
    await db
      .update(schema.quotes)
      .set({ status: "withdrawn" })
      .where(and(eq(schema.quotes.requestId, req.id), eq(schema.quotes.status, "sent")));
    const [quote] = await db
      .insert(schema.quotes)
      .values({
        requestId: req.id,
        amountIqd: amount,
        durationDays,
        note: input.note.trim() || null,
        validUntil: new Date(Date.now() + validDays * 86400000),
        createdBy: user.id,
      })
      .returning();
    await transition(user, req, "pending_client_approval", {
      message: `عرض سعر: ${fmtIqd(amount)} — مدة الإنجاز ${durationDays} يوم`,
    });
    await audit(user.id, "quote.sent", "quote", quote.id, { amount, durationDays });
    refresh();
    return {};
  });
}

/** تعيين المهندس وموعد التسليم وبدء التنفيذ */
export async function assignEngineer(requestId: string, engineerId: string, dueDate: string) {
  return run(async () => {
    const user = await actor(["admin"]);
    const req = await loadRequest(user, requestId);
    const db = await getDb();
    const [eng] = await db.select().from(schema.users).where(eq(schema.users.id, engineerId)).limit(1);
    if (!eng || eng.role !== "engineer" || !eng.isActive) throw new ActionError("اختر مهندساً صحيحاً.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || dueDate < new Date().toISOString().slice(0, 10)) {
      throw new ActionError("اختر موعد تسليم من اليوم فصاعداً.");
    }
    const due = new Date(`${dueDate}T23:59:59`);
    if (req.status === "assigning") {
      await transition(user, req, "in_progress", {
        message: `تم تعيين المهندس المسؤول — موعد التسليم ${fmtDate(due)}`,
        patch: { engineerId, dueDate: due },
      });
    } else if (["in_progress", "revision_requested", "pending_qa"].includes(req.status)) {
      await db.update(schema.serviceRequests).set({ engineerId, dueDate: due, updatedAt: new Date() }).where(eq(schema.serviceRequests.id, req.id));
      await logEvent(user, req.id, "reassigned", `تم تحديث المهندس المسؤول — موعد التسليم ${fmtDate(due)}`, true);
    } else {
      throw new ActionError("لا يمكن التعيين في حالة الطلب الحالية.");
    }
    await audit(user.id, "request.assigned", "service_request", req.id, { engineerId, dueDate });
    await notify([engineerId], { type: "assignment", title: `تم إسناد الطلب ${req.number} إليك`, body: `موعد التسليم ${fmtDate(due)}`, requestId: req.id });
    refresh();
    return {};
  });
}

/** قرار الجودة على إصدار المخرجات */
export async function qaDecision(deliverableId: string, approve: boolean, note: string) {
  return run(async () => {
    const user = await actor(["admin"]);
    const db = await getDb();
    const [d] = await db.select().from(schema.deliverables).where(eq(schema.deliverables.id, deliverableId)).limit(1);
    if (!d || d.status !== "qa_pending") throw new ActionError("هذا الإصدار ليس بانتظار الجودة.");
    const req = await loadRequest(user, d.requestId);
    if (!approve && note.trim().length < 5) throw new ActionError("اكتب ملاحظات الإرجاع للمهندس.");
    await db
      .update(schema.deliverables)
      .set({ status: approve ? "draft" : "returned", qaBy: user.id, qaAt: new Date(), qaNote: note.trim() || null })
      .where(eq(schema.deliverables.id, d.id));
    if (approve) {
      await transition(user, req, "ready_for_delivery", { message: `اعتماد الجودة للإصدار ${d.version}`, visibleToClient: false });
    } else {
      await transition(user, req, "in_progress", { message: `أُرجع الإصدار ${d.version}: ${note.trim()}`, visibleToClient: false });
    }
    await audit(user.id, approve ? "deliverable.qa_approved" : "deliverable.qa_returned", "deliverable", d.id);
    refresh();
    return {};
  });
}

/** إطلاق المخرجات المعتمدة للعميل */
export async function releaseDeliverable(requestId: string) {
  return run(async () => {
    const user = await actor(["admin"]);
    const req = await loadRequest(user, requestId);
    const db = await getDb();
    const [d] = await db
      .select()
      .from(schema.deliverables)
      .where(and(eq(schema.deliverables.requestId, req.id), eq(schema.deliverables.status, "draft")))
      .orderBy(desc(schema.deliverables.version))
      .limit(1);
    if (!d || !d.qaAt) throw new ActionError("لا يوجد إصدار معتمد من الجودة.");
    await db.update(schema.deliverables).set({ status: "released", releasedAt: new Date() }).where(eq(schema.deliverables.id, d.id));
    await transition(user, req, "delivered", { message: `تسليم المخرجات — الإصدار ${d.version}` });
    await audit(user.id, "deliverable.released", "deliverable", d.id);
    refresh();
    return {};
  });
}

/** تغيير دور مستخدم أو إيقافه */
export async function updateUser(userId: string, input: { role?: "client" | "engineer" | "admin"; isActive?: boolean }) {
  return run(async () => {
    const user = await actor(["admin"]);
    if (userId === user.id) throw new ActionError("لا يمكنك تعديل صلاحياتك بنفسك.");
    const db = await getDb();
    await db.update(schema.users).set(input).where(eq(schema.users.id, userId));
    if (input.isActive === false) await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
    await audit(user.id, "user.updated", "user", userId, input);
    refresh();
    return {};
  });
}

/* ───────────── العميل ───────────── */

/** قبول أو رفض عرض السعر */
export async function decideQuote(quoteId: string, accept: boolean, note: string) {
  return run(async () => {
    const user = await actor(["client"]);
    const db = await getDb();
    const [q] = await db.select().from(schema.quotes).where(eq(schema.quotes.id, quoteId)).limit(1);
    if (!q || q.status !== "sent") throw new ActionError("العرض غير متاح.");
    const req = await loadRequest(user, q.requestId);
    if (req.clientId !== user.id) throw new ActionError("غير مصرح");
    if (accept && q.validUntil && q.validUntil < new Date()) throw new ActionError("انتهت صلاحية العرض. اطلب عرضاً جديداً.");
    await db
      .update(schema.quotes)
      .set({ status: accept ? "accepted" : "rejected", decidedAt: new Date(), decisionNote: note.trim() || null })
      .where(eq(schema.quotes.id, q.id));
    await transition(user, req, accept ? "assigning" : "pending_quote", {
      message: accept ? "وافق العميل على عرض السعر" : `رفض العميل العرض${note.trim() ? `: ${note.trim()}` : ""}`,
    });
    await audit(user.id, accept ? "quote.accepted" : "quote.rejected", "quote", q.id);
    refresh();
    return {};
  });
}

/** قبول المخرجات أو طلب تعديل */
export async function decideDelivery(requestId: string, accept: boolean, feedback: string) {
  return run(async () => {
    const user = await actor(["client"]);
    const req = await loadRequest(user, requestId);
    if (!accept && feedback.trim().length < 10) throw new ActionError("وضّح التعديلات المطلوبة (10 أحرف على الأقل).");
    const db = await getDb();
    const [d] = await db
      .select()
      .from(schema.deliverables)
      .where(and(eq(schema.deliverables.requestId, req.id), eq(schema.deliverables.status, "released")))
      .orderBy(desc(schema.deliverables.version))
      .limit(1);
    if (!d) throw new ActionError("لا توجد مخرجات مسلّمة.");
    await db
      .update(schema.deliverables)
      .set({ status: accept ? "accepted" : "revision_requested", clientFeedback: feedback.trim() || null, clientDecisionAt: new Date() })
      .where(eq(schema.deliverables.id, d.id));
    await transition(user, req, accept ? "completed" : "revision_requested", {
      message: accept ? "استلم العميل المخرجات واعتمدها" : `طلب تعديل: ${feedback.trim()}`,
    });
    refresh();
    return {};
  });
}

/* ───────────── المهندس ───────────── */

/** إنشاء إصدار مخرجات جديد (أو إرجاع المسودة الحالية) */
export async function openDeliverable(requestId: string) {
  return run<{ id: string }>(async () => {
    const user = await actor(["engineer", "admin"]);
    const req = await loadRequest(user, requestId);
    if (!["in_progress", "revision_requested"].includes(req.status)) throw new ActionError("الطلب ليس قيد التنفيذ.");
    if (req.status === "revision_requested") {
      await transition(user, req, "in_progress", { message: "بدء العمل على التعديلات" });
    }
    const db = await getDb();
    const [open] = await db
      .select()
      .from(schema.deliverables)
      .where(and(eq(schema.deliverables.requestId, req.id), or(eq(schema.deliverables.status, "returned"), and(eq(schema.deliverables.status, "draft"), isNull(schema.deliverables.qaAt)))))
      .orderBy(desc(schema.deliverables.version))
      .limit(1);
    if (open && ["draft", "returned"].includes(open.status)) return { id: open.id };
    const [last] = await db
      .select({ v: schema.deliverables.version })
      .from(schema.deliverables)
      .where(eq(schema.deliverables.requestId, req.id))
      .orderBy(desc(schema.deliverables.version))
      .limit(1);
    const [created] = await db
      .insert(schema.deliverables)
      .values({ requestId: req.id, version: (last?.v ?? 0) + 1, createdBy: user.id })
      .returning();
    refresh();
    return { id: created.id };
  });
}

/** تقديم المخرجات لمراجعة الجودة */
export async function submitForQa(deliverableId: string, note: string) {
  return run(async () => {
    const user = await actor(["engineer", "admin"]);
    const db = await getDb();
    const [d] = await db.select().from(schema.deliverables).where(eq(schema.deliverables.id, deliverableId)).limit(1);
    if (!d || !["draft", "returned"].includes(d.status) || (d.status === "draft" && d.qaAt)) throw new ActionError("الإصدار غير متاح للتقديم.");
    const req = await loadRequest(user, d.requestId);
    const files = await db
      .select({ id: schema.documents.id })
      .from(schema.documents)
      .where(and(eq(schema.documents.deliverableId, d.id), isNull(schema.documents.deletedAt)));
    const [hasItems] =
      req.serviceCode === "quantities"
        ? await db.select({ id: schema.quantityItems.id }).from(schema.quantityItems).where(eq(schema.quantityItems.requestId, req.id)).limit(1)
        : req.serviceCode === "design-review"
          ? await db.select({ id: schema.reviewComments.id }).from(schema.reviewComments).where(eq(schema.reviewComments.requestId, req.id)).limit(1)
          : [];
    if (!files.length && !hasItems) throw new ActionError("أرفق ملفات المخرجات أو أدخل البنود/الملاحظات قبل التقديم.");
    await db.update(schema.deliverables).set({ status: "qa_pending", note: note.trim() || null }).where(eq(schema.deliverables.id, d.id));
    await transition(user, req, "pending_qa", { message: `تقديم الإصدار ${d.version} لمراجعة الجودة`, visibleToClient: false });
    await notify(await adminIds(), { type: "qa.requested", title: `${req.number}: مخرجات بانتظار الجودة`, requestId: req.id });
    refresh();
    return {};
  });
}

/* ───────────── الإشعارات ───────────── */

export async function markNotificationsRead() {
  return run(async () => {
    const user = await actor();
    const db = await getDb();
    await db
      .update(schema.notifications)
      .set({ readAt: new Date() })
      .where(and(eq(schema.notifications.userId, user.id), isNull(schema.notifications.readAt)));
    refresh();
    return {};
  });
}
