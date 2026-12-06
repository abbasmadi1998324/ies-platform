"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb, schema } from "@/lib/db";
import { createSession, getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { getOrCreateGuest, mergeGuestInto } from "@/lib/auth/guest";
import { adminPhoneList, otpRequired } from "@/lib/auth/mode";
import { toE164Iraq } from "@/lib/auth/phone";
import { ActionError, adminIds, attachmentCounts, loadRequest, logEvent, nextRequestNumber, notify, transition } from "@/lib/requests/core";
import { clientEditable } from "@/lib/requests/status";
import { serviceForms, isServiceSlug } from "@/lib/services/registry";
import { sanitize, validateAll } from "@/lib/services/engine";
import type { FormData as WizardData, FormErrors } from "@/lib/services/form-types";
import { audit } from "@/lib/audit";
import { run } from "./result";

async function requireClient() {
  const user = await getCurrentUser();
  if (!user) throw new ActionError("انتهت الجلسة. سجّل الدخول مجدداً.");
  return user;
}

/** حفظ المسودة (ينشئ الطلب عند أول حفظ) */
export async function saveDraft(input: { requestId?: string; service: string; data: WizardData; step: number }) {
  return run(async () => {
    // بدء طلب جديد لا يتطلب الدخول: يُنشأ حساب ضيف ويُطلب الرقم عند الإرسال
    const user = !input.requestId && !otpRequired() ? await getOrCreateGuest() : await requireClient();
    if (user.role !== "client") throw new ActionError("إنشاء الطلبات متاح لحسابات العملاء فقط.");
    if (!isServiceSlug(input.service)) throw new ActionError("خدمة غير معروفة");
    const { form } = serviceForms[input.service];
    const data = sanitize(form, input.data ?? {});
    const title = form.title(data)?.slice(0, 200) ?? null;
    const governorate = typeof data.governorate === "string" ? data.governorate : null;
    const db = await getDb();

    if (!input.requestId) {
      const [created] = await db
        .insert(schema.serviceRequests)
        .values({
          serviceCode: input.service,
          clientId: user.id,
          formVersion: form.version,
          formData: data,
          currentStep: input.step,
          title,
          governorate,
        })
        .returning({ id: schema.serviceRequests.id });
      await audit(user.id, "request.draft_created", "service_request", created.id, { service: input.service });
      return { id: created.id };
    }

    const req = await loadRequest(user, input.requestId);
    if (req.clientId !== user.id) throw new ActionError("غير مصرح");
    if (!clientEditable.includes(req.status)) throw new ActionError("لا يمكن تعديل الطلب في حالته الحالية.");
    await db
      .update(schema.serviceRequests)
      .set({ formData: data, currentStep: input.step, title, governorate, updatedAt: new Date() })
      .where(eq(schema.serviceRequests.id, req.id));
    return { id: req.id };
  });
}

/** إرسال الطلب: تحقق كامل على الخادم + رقم + حالة + سجل + إشعارات */
export async function submitRequest(requestId: string, contact: { name?: string; phone?: string } = {}) {
  return run<{ id: string; errors?: FormErrors; firstStep?: string | null }>(async () => {
    let user = await requireClient();
    let req = await loadRequest(user, requestId);
    if (req.clientId !== user.id) throw new ActionError("غير مصرح");
    if (!clientEditable.includes(req.status)) throw new ActionError("تم إرسال هذا الطلب مسبقاً.");
    if (!isServiceSlug(req.serviceCode)) throw new ActionError("خدمة غير معروفة");

    const { form } = serviceForms[req.serviceCode];
    const data = sanitize(form, req.formData);
    const { errors, firstStep } = validateAll(form, data, await attachmentCounts(req.id));
    if (Object.keys(errors).length) {
      return { id: req.id, errors, firstStep };
    }

    // بيانات التواصل (آخر خطوة): الاسم والرقم
    const claimed = await applyContact(user, contact, typeof data.governorate === "string" ? data.governorate : null);
    if ("errors" in claimed) return { id: req.id, errors: claimed.errors, firstStep: "review" };
    if (claimed.user.id !== user.id) req = await loadRequest(claimed.user, req.id);
    user = claimed.user;

    const db = await getDb();
    if (req.status === "draft") {
      const number = await nextRequestNumber(db, req.serviceCode);
      const submitted = await transition(user, req, "submitted", {
        message: "تم إرسال الطلب",
        patch: { number, submittedAt: new Date(), formData: data },
      });
      const screening = await transition(user, submitted, "pending_screening", { system: true, message: "الطلب بانتظار تدقيق فريق المنصة" });
      await notify([user.id], {
        type: "request.created",
        title: `تم استلام طلبك ${number}`,
        body: "سيراجع فريق المنصة طلبك ويتواصل معك.",
        requestId: req.id,
      });
      void screening;
    } else {
      // info_required ← استكمال البيانات
      await transition(user, req, "pending_screening", { message: "قام العميل باستكمال البيانات المطلوبة", patch: { formData: data } });
      await notify(await adminIds(), { type: "request.completed_info", title: `${req.number}: تم استكمال البيانات`, requestId: req.id });
    }
    refresh();
    return { id: req.id };
  });
}

/**
 * يثبّت اسم العميل ورقمه عند الإرسال.
 * - حساب ضيف + رقم جديد: يُسجَّل الرقم على الحساب نفسه.
 * - حساب ضيف + رقم مسجّل لعميل: تُنقل المسودة لحسابه ويُفتح حسابه.
 */
async function applyContact(
  user: CurrentUser,
  contact: { name?: string; phone?: string },
  governorate: string | null,
): Promise<{ user: CurrentUser } | { errors: FormErrors }> {
  const errors: FormErrors = {};
  const name = (contact.name ?? "").trim() || user.fullName || "";
  if (name.length < 3 || name.length > 120) errors["contact.name"] = "أدخل الاسم الكامل (3 أحرف على الأقل)";

  let phone = user.phone;
  if (!phone) {
    if (otpRequired()) throw new ActionError("سجّل الدخول برقم هاتفك لإرسال الطلب.");
    phone = toE164Iraq(contact.phone ?? "");
    if (!phone) errors["contact.phone"] = "أدخل رقم موبايل عراقي صحيح، مثل 07801234567";
  }
  if (Object.keys(errors).length || !phone) return { errors };

  const db = await getDb();
  let target = user;
  if (!user.phone) {
    if (adminPhoneList().includes(phone)) return { errors: { "contact.phone": "هذا الرقم مخصص لفريق المنصة. استخدم رقماً آخر." } };
    const [existing] = await db.select().from(schema.users).where(eq(schema.users.phone, phone)).limit(1);
    if (existing) {
      if (existing.role !== "client") return { errors: { "contact.phone": "هذا الرقم مخصص لفريق المنصة. استخدم رقماً آخر." } };
      if (!existing.isActive) return { errors: { "contact.phone": "الحساب المرتبط بهذا الرقم موقوف. تواصل مع إدارة المنصة." } };
      await mergeGuestInto(user.id, existing.id);
      await createSession(existing.id);
      target = { id: existing.id, phone: existing.phone, fullName: existing.fullName, email: existing.email, governorate: existing.governorate, role: existing.role };
    } else {
      await db.update(schema.users).set({ phone }).where(eq(schema.users.id, user.id));
      await audit(user.id, "user.phone_added", "user", user.id);
      target = { ...user, phone };
    }
  }
  const patch: Partial<typeof schema.users.$inferInsert> = { lastLoginAt: new Date() };
  if (target.fullName !== name) patch.fullName = name;
  if (!target.governorate && governorate) patch.governorate = governorate;
  await db.update(schema.users).set(patch).where(eq(schema.users.id, target.id));
  return { user: { ...target, fullName: name, governorate: target.governorate ?? governorate } };
}

/** إلغاء الطلب من العميل (قبل البدء بالتنفيذ) أو من الإدارة */
export async function cancelRequest(requestId: string, reason: string) {
  return run(async () => {
    const user = await requireClient();
    const req = await loadRequest(user, requestId);
    const text = reason.trim();
    if (user.role === "admin" && text.length < 5) throw new ActionError("اكتب سبب الإلغاء.");
    await transition(user, req, "cancelled", { message: text || "ألغى العميل الطلب", patch: { cancelledReason: text || null } });
    refresh();
    return {};
  });
}

/** إضافة رسالة أو ملاحظة داخلية */
export async function sendMessage(requestId: string, body: string, visibility: "client" | "internal") {
  return run(async () => {
    const user = await requireClient();
    const req = await loadRequest(user, requestId);
    const text = body.trim();
    if (text.length < 1 || text.length > 4000) throw new ActionError("اكتب رسالة (حتى 4000 حرف).");
    if (user.role === "client" && visibility === "internal") throw new ActionError("غير مصرح");
    if (req.status === "draft") throw new ActionError("أرسل الطلب أولاً لتتمكن من المراسلة.");
    const db = await getDb();
    await db.insert(schema.requestMessages).values({ requestId: req.id, senderId: user.id, body: text, visibility });
    const recipients =
      user.role === "client"
        ? [req.engineerId, ...(await adminIds())]
        : visibility === "client"
          ? [req.clientId, req.engineerId, ...(await adminIds())]
          : [req.engineerId, ...(await adminIds())];
    await notify(
      recipients.filter((id) => id !== user.id),
      {
        type: visibility === "internal" ? "message.internal" : "message.client",
        title: `${req.number}: ${visibility === "internal" ? "ملاحظة داخلية جديدة" : "رسالة جديدة"}`,
        body: text.slice(0, 140),
        requestId: req.id,
      },
    );
    if (visibility === "client") await logEvent(user, req.id, "message", "رسالة جديدة", true);
    refresh();
    return {};
  });
}
