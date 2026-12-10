"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { applyContact } from "@/lib/auth/contact";
import { getOrCreateGuest } from "@/lib/auth/guest";
import { otpRequired } from "@/lib/auth/mode";
import { ActionError, adminIds, attachmentCounts, loadRequest, logEvent, nextRequestNumber, notify, transition } from "@/lib/requests/core";
import { clientEditable } from "@/lib/requests/status";
import { serviceForms, isServiceSlug } from "@/lib/services/registry";
import { sanitize, validateAll } from "@/lib/services/engine";
import type { FormData as WizardData, FormErrors } from "@/lib/services/form-types";
import { audit } from "@/lib/audit";
import { run } from "./result";
import { assertDraftQuota } from "@/lib/market/limits";
import { legacyAcceptsNew } from "@/lib/legacy/sections";

async function requireClient() {
  const user = await getCurrentUser();
  if (!user) throw new ActionError("انتهت الجلسة. سجّل الدخول مجدداً.");
  return user;
}

/** حفظ المسودة (ينشئ الطلب عند أول حفظ) */
export async function saveDraft(input: { requestId?: string; service: string; data: WizardData; step: number }) {
  return run(async () => {
    // المسار السابق (فريق المنصة) لا يقبل طلبات جديدة؛ المسودات القائمة تبقى قابلة للإكمال
    if (!input.requestId && !legacyAcceptsNew(input.service)) throw new ActionError("لم يعد هذا المسار يستقبل طلبات جديدة. اطلب الخدمة من سوق الخدمات الهندسية لتصلك عروض المهندسين والشركات.");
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
      await assertDraftQuota(user.id);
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
