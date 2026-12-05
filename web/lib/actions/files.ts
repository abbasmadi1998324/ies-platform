"use server";

import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { and, eq, isNull } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { ActionError, loadRequest, logEvent, notify } from "@/lib/requests/core";
import { clientEditable } from "@/lib/requests/status";
import { attachmentFields } from "@/lib/services/engine";
import { serviceForms, isServiceSlug } from "@/lib/services/registry";
import { createUploadTarget, inspectObject, localPath, storageDriver, type UploadTarget } from "@/lib/storage";
import { deliverableKinds, extOf, matchSpec } from "@/lib/storage/file-kinds";
import type { FileKind } from "@/lib/services/form-types";
import { audit } from "@/lib/audit";
import { run } from "./result";

const MAX_FILES_PER_REQUEST = 120;

type StartInput = {
  requestId: string;
  slotKey: string;
  name: string;
  size: number;
  /** للمخرجات */
  deliverableId?: string;
};

/** المرحلة 1: التحقق من الصلاحية والنوع والحجم وإصدار رابط رفع موقّع */
export async function startUpload(input: StartInput) {
  return run<{ versionId: string; documentId: string; target: UploadTarget }>(async () => {
    const user = await getCurrentUser();
    if (!user) throw new ActionError("انتهت الجلسة. سجّل الدخول مجدداً.");
    const req = await loadRequest(user, input.requestId);
    if (storageDriver() === "none") throw new ActionError("خدمة تخزين الملفات غير مفعّلة حالياً.");

    let kinds: FileKind[];
    let category: "input" | "deliverable" = "input";
    let title: string;

    if (input.deliverableId) {
      if (user.role === "client") throw new ActionError("غير مصرح");
      const db = await getDb();
      const [d] = await db.select().from(schema.deliverables).where(eq(schema.deliverables.id, input.deliverableId)).limit(1);
      if (!d || d.requestId !== req.id || !["draft", "returned"].includes(d.status) || (d.status === "draft" && d.qaAt)) {
        throw new ActionError("لا يمكن إضافة ملفات لهذا الإصدار.");
      }
      kinds = deliverableKinds;
      category = "deliverable";
      title = "مخرجات";
    } else {
      if (req.clientId !== user.id && user.role !== "admin") throw new ActionError("غير مصرح");
      if (user.role !== "admin" && !clientEditable.includes(req.status)) {
        throw new ActionError("لا يمكن إضافة ملفات في حالة الطلب الحالية.");
      }
      if (!isServiceSlug(req.serviceCode)) throw new ActionError("خدمة غير معروفة");
      const slot = attachmentFields(serviceForms[req.serviceCode].form).find((f) => f.key === input.slotKey);
      if (!slot || slot.type !== "attachment") throw new ActionError("خانة مرفقات غير معروفة");
      kinds = slot.accept;
      title = slot.label;
    }

    const name = input.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 180);
    const match = matchSpec(kinds, name);
    if (!match) throw new ActionError("صيغة الملف غير مقبولة لهذه الخانة.");
    if (!Number.isFinite(input.size) || input.size <= 0) throw new ActionError("الملف فارغ.");
    if (input.size > match.maxBytes) {
      throw new ActionError(`حجم الملف أكبر من الحد المسموح (${Math.round(match.maxBytes / 1024 / 1024)} ميغابايت).`);
    }

    const db = await getDb();
    const existing = await db
      .select({ id: schema.documents.id })
      .from(schema.documents)
      .where(and(eq(schema.documents.requestId, req.id), isNull(schema.documents.deletedAt)));
    if (existing.length >= MAX_FILES_PER_REQUEST) throw new ActionError("وصلت إلى الحد الأقصى لعدد الملفات في الطلب.");

    const [doc] = await db
      .insert(schema.documents)
      .values({ requestId: req.id, slotKey: input.slotKey, category, deliverableId: input.deliverableId ?? null, title })
      .returning();
    const storageKey = `requests/${req.id}/${doc.id}/v1/${randomUUID()}.${extOf(name)}`;
    const [version] = await db
      .insert(schema.documentVersions)
      .values({
        documentId: doc.id,
        version: 1,
        storageKey,
        originalName: name,
        mimeType: match.spec.mime,
        sizeBytes: input.size,
        uploadedBy: user.id,
      })
      .returning();

    const target = await createUploadTarget(storageKey, match.spec.mime, match.maxBytes);
    return { versionId: version.id, documentId: doc.id, target };
  });
}

/** المرحلة 2: بعد الرفع — التحقق من الحجم الفعلي ونوع المحتوى (وليس الامتداد فقط) */
export async function finishUpload(versionId: string) {
  return run<{ status: "ready" | "rejected"; reason?: string }>(async () => {
    const user = await getCurrentUser();
    if (!user) throw new ActionError("انتهت الجلسة.");
    const db = await getDb();
    const [row] = await db
      .select({ v: schema.documentVersions, d: schema.documents })
      .from(schema.documentVersions)
      .innerJoin(schema.documents, eq(schema.documents.id, schema.documentVersions.documentId))
      .where(eq(schema.documentVersions.id, versionId))
      .limit(1);
    if (!row || row.v.uploadedBy !== user.id) throw new ActionError("الملف غير موجود");
    if (row.v.status !== "pending") return { status: row.v.status as "ready" | "rejected" };

    const req = await loadRequest(user, row.d.requestId);
    const info = await inspectObject(row.v.storageKey);
    let reason: string | undefined;
    const kinds: FileKind[] =
      row.d.category === "deliverable"
        ? deliverableKinds
        : ((isServiceSlug(req.serviceCode) &&
            (attachmentFields(serviceForms[req.serviceCode].form).find((f) => f.key === row.d.slotKey) as { accept?: FileKind[] })?.accept) ||
          []);
    const match = matchSpec(kinds, row.v.originalName);

    if (!info) reason = "لم يكتمل رفع الملف.";
    else if (!match) reason = "صيغة غير مقبولة.";
    else if (info.size > match.maxBytes) reason = "الملف أكبر من الحد المسموح.";
    else if (info.size === 0) reason = "الملف فارغ.";
    else if (match.spec.magic && !match.spec.magic(info.head)) reason = "محتوى الملف لا يطابق صيغته.";

    let sha256: string | null = null;
    if (!reason && storageDriver() === "local") {
      sha256 = createHash("sha256").update(await readFile(localPath(row.v.storageKey))).digest("hex");
    }

    await db
      .update(schema.documentVersions)
      .set({ status: reason ? "rejected" : "ready", rejectReason: reason ?? null, sizeBytes: info?.size ?? row.v.sizeBytes, sha256 })
      .where(eq(schema.documentVersions.id, versionId));

    if (reason) {
      await db.update(schema.documents).set({ deletedAt: new Date(), deletedBy: user.id }).where(eq(schema.documents.id, row.d.id));
      return { status: "rejected" as const, reason };
    }

    await audit(user.id, "file.uploaded", "document", row.d.id, { request: req.id, slot: row.d.slotKey, name: row.v.originalName, size: info?.size });
    if (req.status !== "draft" && row.d.category === "input") {
      await logEvent(user, req.id, "file_uploaded", `رفع ملف: ${row.v.originalName}`, true);
      if (user.id === req.clientId) {
        await notify([req.engineerId], { type: "file.uploaded", title: `${req.number}: ملف جديد من العميل`, requestId: req.id });
      }
    }
    return { status: "ready" as const };
  });
}

/** حذف منطقي لمرفق (مع سجل) */
export async function removeDocument(documentId: string) {
  return run(async () => {
    const user = await getCurrentUser();
    if (!user) throw new ActionError("انتهت الجلسة.");
    const db = await getDb();
    const [doc] = await db.select().from(schema.documents).where(eq(schema.documents.id, documentId)).limit(1);
    if (!doc || doc.deletedAt) throw new ActionError("الملف غير موجود");
    const req = await loadRequest(user, doc.requestId);

    if (doc.category === "input") {
      if (user.role !== "admin" && (req.clientId !== user.id || !clientEditable.includes(req.status))) {
        throw new ActionError("لا يمكن حذف الملف في حالة الطلب الحالية.");
      }
    } else {
      const [d] = await db.select().from(schema.deliverables).where(eq(schema.deliverables.id, doc.deliverableId!)).limit(1);
      if (user.role === "client" || !d || !["draft", "returned"].includes(d.status) || (d.status === "draft" && d.qaAt)) {
        throw new ActionError("لا يمكن حذف ملف من مخرجات معتمدة.");
      }
    }
    await db.update(schema.documents).set({ deletedAt: new Date(), deletedBy: user.id }).where(eq(schema.documents.id, doc.id));
    await audit(user.id, "file.deleted", "document", doc.id, { request: req.id });
    refresh();
    return {};
  });
}
