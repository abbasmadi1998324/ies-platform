"use server";

import { and, eq, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { ActionError, loadRequest } from "@/lib/requests/core";
import { normalizeDigits } from "@/lib/forms/validate";
import { audit } from "@/lib/audit";
import { run } from "./result";

const EDITABLE = ["in_progress", "revision_requested"];

async function engineerFor(requestId: string, service: string) {
  const user = await getCurrentUser();
  if (!user || (user.role !== "engineer" && user.role !== "admin")) throw new ActionError("غير مصرح");
  const req = await loadRequest(user, requestId);
  if (req.serviceCode !== service) throw new ActionError("نوع الطلب غير مطابق");
  if (!EDITABLE.includes(req.status)) throw new ActionError("لا يمكن التعديل إلا أثناء التنفيذ.");
  return { user, req };
}

const toNum = (v: string) => {
  const s = normalizeDigits(v ?? "").replace(/[,،٬\s]/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
};
const clean = (v: unknown, max = 500) => {
  const s = String(v ?? "").trim();
  return s ? s.slice(0, max) : null;
};

/* ───────────── جدول الكميات ───────────── */

export type QuantityItemInput = {
  id?: string;
  itemNo: string;
  description: string;
  unit: string;
  quantity: string;
  location?: string;
  drawingRef?: string;
  measurementBasis?: string;
  assumptions?: string;
  notes?: string;
  wastePct?: string;
  unitPrice?: string;
};

export async function saveQuantityItem(requestId: string, input: QuantityItemInput) {
  return run(async () => {
    const { user, req } = await engineerFor(requestId, "quantities");
    const quantity = toNum(input.quantity);
    const waste = toNum(input.wastePct ?? "");
    const price = toNum(input.unitPrice ?? "");
    if (!clean(input.itemNo, 30)) throw new ActionError("رقم البند مطلوب.");
    if (!clean(input.description, 1000)) throw new ActionError("وصف البند مطلوب.");
    if (!clean(input.unit, 20)) throw new ActionError("الوحدة مطلوبة.");
    if (quantity === null || Number.isNaN(quantity) || quantity < 0) throw new ActionError("أدخل كمية صحيحة.");
    if (Number.isNaN(waste) || (waste !== null && (waste < 0 || waste > 100))) throw new ActionError("نسبة الهدر بين 0 و100.");
    if (Number.isNaN(price) || (price !== null && price < 0)) throw new ActionError("سعر الوحدة غير صحيح.");

    const values = {
      itemNo: clean(input.itemNo, 30)!,
      description: clean(input.description, 1000)!,
      unit: clean(input.unit, 20)!,
      quantity: String(quantity),
      location: clean(input.location),
      drawingRef: clean(input.drawingRef),
      measurementBasis: clean(input.measurementBasis),
      assumptions: clean(input.assumptions),
      notes: clean(input.notes),
      wastePct: waste === null ? null : String(waste),
      unitPrice: price === null ? null : String(price),
    };
    const db = await getDb();
    if (input.id) {
      const [row] = await db
        .update(schema.quantityItems)
        .set(values)
        .where(and(eq(schema.quantityItems.id, input.id), eq(schema.quantityItems.requestId, req.id)))
        .returning({ id: schema.quantityItems.id });
      if (!row) throw new ActionError("البند غير موجود");
    } else {
      const [{ max }] = await db
        .select({ max: sql<number>`coalesce(max(${schema.quantityItems.sortOrder}), 0)::int` })
        .from(schema.quantityItems)
        .where(eq(schema.quantityItems.requestId, req.id));
      await db.insert(schema.quantityItems).values({ ...values, requestId: req.id, sortOrder: Number(max) + 1, createdBy: user.id });
    }
    await audit(user.id, input.id ? "boq.item_updated" : "boq.item_added", "service_request", req.id, { itemNo: values.itemNo });
    refresh();
    return {};
  });
}

export async function deleteQuantityItem(requestId: string, itemId: string) {
  return run(async () => {
    const { user, req } = await engineerFor(requestId, "quantities");
    const db = await getDb();
    await db.delete(schema.quantityItems).where(and(eq(schema.quantityItems.id, itemId), eq(schema.quantityItems.requestId, req.id)));
    await audit(user.id, "boq.item_deleted", "service_request", req.id, { itemId });
    refresh();
    return {};
  });
}

/* ───────────── ملاحظات المراجعة ───────────── */

export type ReviewCommentInput = {
  id?: string;
  discipline: string;
  drawingRef?: string;
  description: string;
  severity: string;
  impact?: string;
  recommendation?: string;
  resolutionStatus: string;
};

const SEVERITIES = ["critical", "high", "medium", "low"];
const RESOLUTIONS = ["open", "in_progress", "resolved", "rejected"];

export async function saveReviewComment(requestId: string, input: ReviewCommentInput) {
  return run(async () => {
    const { user, req } = await engineerFor(requestId, "design-review");
    if (!clean(input.discipline, 60)) throw new ActionError("التخصص مطلوب.");
    if (!clean(input.description, 3000)) throw new ActionError("وصف الملاحظة مطلوب.");
    if (!SEVERITIES.includes(input.severity)) throw new ActionError("اختر درجة الأهمية.");
    if (!RESOLUTIONS.includes(input.resolutionStatus)) throw new ActionError("اختر حالة المعالجة.");
    const values = {
      discipline: clean(input.discipline, 60)!,
      drawingRef: clean(input.drawingRef),
      description: clean(input.description, 3000)!,
      severity: input.severity,
      impact: clean(input.impact, 2000),
      recommendation: clean(input.recommendation, 3000),
      resolutionStatus: input.resolutionStatus,
    };
    const db = await getDb();
    if (input.id) {
      await db
        .update(schema.reviewComments)
        .set(values)
        .where(and(eq(schema.reviewComments.id, input.id), eq(schema.reviewComments.requestId, req.id)));
    } else {
      const [{ max }] = await db
        .select({ max: sql<number>`coalesce(max(${schema.reviewComments.commentNo}), 0)::int` })
        .from(schema.reviewComments)
        .where(eq(schema.reviewComments.requestId, req.id));
      await db.insert(schema.reviewComments).values({ ...values, requestId: req.id, commentNo: Number(max) + 1, createdBy: user.id });
    }
    await audit(user.id, input.id ? "review.comment_updated" : "review.comment_added", "service_request", req.id);
    refresh();
    return {};
  });
}

export async function deleteReviewComment(requestId: string, commentId: string) {
  return run(async () => {
    const { user, req } = await engineerFor(requestId, "design-review");
    const db = await getDb();
    await db.delete(schema.reviewComments).where(and(eq(schema.reviewComments.id, commentId), eq(schema.reviewComments.requestId, req.id)));
    await audit(user.id, "review.comment_deleted", "service_request", req.id, { commentId });
    refresh();
    return {};
  });
}
