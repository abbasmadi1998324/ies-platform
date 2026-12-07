"use server";

import { and, eq, lt, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { getOrCreateGuest } from "@/lib/auth/guest";
import { otpRequired } from "@/lib/auth/mode";
import { applyContact } from "@/lib/auth/contact";
import { ActionError } from "@/lib/requests/core";
import { audit } from "@/lib/audit";
import { computeTakeoff } from "@/lib/takeoff/engine";
import { normalizeInput, validateInput, type InputIssue } from "@/lib/takeoff/input";
import { defaultRates, ratesFingerprint } from "@/lib/takeoff/rates";
import { loadRates } from "@/lib/takeoff/server";
import { run } from "./result";
import { getObjectBytes } from "@/lib/storage";
import { AI_IMAGE_MAX_MB, getPlan, MAX_EXTRACTIONS_PER_PLAN, planKindOf } from "@/lib/takeoff/plans";
import { AI_MODEL, aiConfigured, extractSpacesFromPlan } from "@/lib/takeoff/ai";
import type { Space } from "@/lib/takeoff/input";

const MAX_INPUT_BYTES = 100_000;

async function nextNumber() {
  const db = await getDb();
  const year = new Date().getFullYear();
  const [row] = await db
    .insert(schema.requestCounters)
    .values({ prefix: "QE", year, lastValue: 1 })
    .onConflictDoUpdate({
      target: [schema.requestCounters.prefix, schema.requestCounters.year],
      set: { lastValue: sql`${schema.requestCounters.lastValue} + 1` },
    })
    .returning();
  return `QE-${year}-${String(row.lastValue).padStart(5, "0")}`;
}

/**
 * إصدار تقرير الحصر التقديري.
 * يُعاد الحساب على الخادم بالمعدلات الحالية (لا تُقبل أرقام من المتصفح)،
 * ويُحفظ التقرير كلقطة كاملة مع المعدلات المستخدمة.
 */
export async function issueEstimate(raw: unknown) {
  return run<{ id?: string; issues?: InputIssue[] }>(async () => {
    if (JSON.stringify(raw ?? null).length > MAX_INPUT_BYTES) throw new ActionError("حجم البيانات كبير جداً.");
    const input = normalizeInput(raw);
    const issues = validateInput(input, { forIssue: true });
    if (issues.length) return { issues };

    let user = (await getCurrentUser()) ?? (otpRequired() ? null : await getOrCreateGuest());
    if (!user) throw new ActionError("سجّل الدخول برقم هاتفك لإصدار التقرير.");
    // المخطط المعماري شرط أساسي: يجب أن يكون مرفوعاً فعلاً ومملوكاً لصاحب الحصر
    const plan = input.plan ? await getPlan(user, input.plan.id) : null;
    if (!plan) return { issues: [{ path: "plan", message: "ارفع المخطط المعماري — لا يُصدر حصر بدونه." }] };
    input.plan = { id: plan.id, name: plan.fileName, size: plan.size, kind: planKindOf(plan.mime) };
    // الضيف: يُثبّت اسمه ورقمه على حسابه. المستخدم المسجّل لا يتغير حسابه (قد يُعدّ الحصر لصاحب مشروع آخر).
    if (!user.phone) {
      const claimed = await applyContact(user, { name: input.project.owner, phone: input.project.phone }, input.project.governorate || null);
      if ("errors" in claimed) {
        return {
          issues: Object.entries(claimed.errors).map(([k, message]) => ({ path: k === "contact.phone" ? "project.phone" : "project.owner", message })),
        };
      }
      user = claimed.user;
    }

    const rates = await loadRates();
    const result = computeTakeoff(input, rates);
    if (!result.groups.length) throw new ActionError("لا توجد نتائج للإصدار. تأكد من مساحات الطوابق وارتفاعاتها.");
    const used = rates.filter((r) => result.ratesUsed.includes(r.key));

    const db = await getDb();
    const number = await nextNumber();
    const [row] = await db
      .insert(schema.takeoffEstimates)
      .values({
        number,
        ownerId: user.id,
        title: input.project.name.slice(0, 200),
        input,
        result: result as unknown as Record<string, unknown>,
        rates: used as unknown as Record<string, unknown>[],
        ratesFingerprint: ratesFingerprint(rates),
        engineVersion: result.engineVersion,
      })
      .returning({ id: schema.takeoffEstimates.id });
    await audit(user.id, "takeoff.issued", "takeoff_estimate", row.id, { number, items: result.groups.reduce((s, g) => s + g.items.length, 0) });
    return { id: row.id };
  });
}

/* ───────────── الاستخراج الآلي للفضاءات من المخطط ───────────── */

/**
 * يقرأ المخطط المعماري المرفوع بالذكاء الاصطناعي ويقترح جدول الفضاءات.
 * لا يُرسل إلا ملف المخطط وأسماء الطوابق. النتيجة تُعرض للمستخدم ليراجعها ويعدّلها.
 */
export async function extractPlanSpaces(planId: string, floorsRaw: { id: string; name: string }[]) {
  return run<{ spaces: Space[]; warnings: string[]; model: string; at: string; scaleNote: string; notConfigured?: boolean }>(async () => {
    const user = await getCurrentUser();
    if (!user) throw new ActionError("انتهت الجلسة. أعد رفع المخطط.");
    const plan = await getPlan(user, String(planId));
    if (!plan) throw new ActionError("المخطط غير موجود. ارفعه مجدداً.");
    const floors = (Array.isArray(floorsRaw) ? floorsRaw : []).slice(0, 8).map((f) => ({ id: String(f?.id ?? "").slice(0, 20), name: String(f?.name ?? "").slice(0, 60) || "طابق" }));
    if (!floors.length) throw new ActionError("أضف الطوابق أولاً.");

    const kind = planKindOf(plan.mime);
    if (kind === "dwg") throw new ActionError("ملفات DWG/DXF لا تُقرأ آلياً. ارفع نسخة PDF أو صورة من المساقط، أو أدخل الفضاءات يدوياً.");
    if (kind === "image" && plan.size > AI_IMAGE_MAX_MB * 1024 * 1024) throw new ActionError(`الصورة أكبر من ${AI_IMAGE_MAX_MB} ميغابايت للقراءة الآلية. صغّرها أو ارفع PDF.`);
    if (!aiConfigured()) {
      return { spaces: [], warnings: [], model: "", at: "", scaleNote: "", notConfigured: true };
    }

    // حد المحاولات (لكل محاولة كلفة): يُحجز قبل الطلب
    const db = await getDb();
    const reserved = await db
      .update(schema.takeoffPlans)
      .set({ extractCount: sql`${schema.takeoffPlans.extractCount} + 1` })
      .where(and(eq(schema.takeoffPlans.id, plan.id), lt(schema.takeoffPlans.extractCount, MAX_EXTRACTIONS_PER_PLAN)))
      .returning({ n: schema.takeoffPlans.extractCount });
    if (!reserved.length) throw new ActionError(`استُنفدت محاولات الاستخراج الآلي لهذا المخطط (${MAX_EXTRACTIONS_PER_PLAN}). عدّل الجدول يدوياً.`);

    const bytes = await getObjectBytes(plan.storageKey);
    if (!bytes) throw new ActionError("تعذر قراءة ملف المخطط من التخزين.");
    const res = await extractSpacesFromPlan({ bytes, mime: plan.mime }, floors.map((f) => f.name));
    if (!res.ok) {
      if (res.notConfigured) return { spaces: [], warnings: [], model: "", at: "", scaleNote: "", notConfigured: true };
      throw new ActionError(res.error);
    }

    const at = new Date().toISOString();
    const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(v * 100) / 100));
    const spaces: Space[] = res.data.spaces
      .filter((x) => Number.isFinite(x.length_m) && Number.isFinite(x.width_m) && x.length_m > 0 && x.width_m > 0)
      .slice(0, 150)
      .map((x, i) => ({
        id: `ai${Date.now().toString(36)}${i}`.slice(0, 20),
        floorId: floors[Math.min(floors.length - 1, Math.max(0, Math.round(x.floor_index)))].id,
        type: x.type,
        name: (x.name || "").trim().slice(0, 80),
        length: clamp(Math.max(x.length_m, x.width_m), 0.3, 200),
        width: clamp(Math.min(x.length_m, x.width_m), 0.3, 200),
        count: Math.min(50, Math.max(1, Math.round(x.count || 1))),
        source: "ai" as const,
      }));
    const warnings = [
      ...(res.data.plan_readable ? [] : ["لم يُتعرف على مسقط واضح في الملف."]),
      ...(res.data.spaces.some((x) => x.dims_source === "estimated") ? ["بعض الأبعاد مقدّرة من النسب لعدم وضوح الأبعاد المكتوبة — راجعها."] : []),
      ...res.data.warnings,
    ]
      .map((w) => String(w).trim().slice(0, 400))
      .filter(Boolean)
      .slice(0, 12);

    await db
      .update(schema.takeoffPlans)
      .set({ extraction: { model: res.model || AI_MODEL, at, spaces: res.data.spaces, warnings, scaleNote: res.data.scale_note }, extractedAt: new Date() })
      .where(eq(schema.takeoffPlans.id, plan.id));
    await audit(user.id, "takeoff.plan_extracted", "takeoff_plan", plan.id, { spaces: spaces.length, model: res.model || AI_MODEL });
    return { spaces, warnings, model: res.model || AI_MODEL, at, scaleNote: String(res.data.scale_note ?? "").slice(0, 300) };
  });
}

/* ───────────── مكتبة المعدلات (الإدارة) ───────────── */

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") throw new ActionError("غير مصرح");
  return user;
}

export type RatePatch = { params: Record<string, number>; wastePct: number; source: string; approved: boolean; note?: string };

export async function saveRate(key: string, patch: RatePatch) {
  return run(async () => {
    const user = await requireAdmin();
    const base = defaultRates.find((r) => r.key === key);
    if (!base) throw new ActionError("المعدل غير موجود");

    const params: Record<string, number> = {};
    for (const p of base.params) {
      const v = Number(patch.params?.[p.key]);
      if (!Number.isFinite(v)) throw new ActionError(`أدخل قيمة رقمية لـ «${p.label}».`);
      if (v < p.min || v > p.max) throw new ActionError(`قيمة «${p.label}» يجب أن تكون بين ${p.min} و${p.max}.`);
      params[p.key] = v;
    }
    const wastePct = Number(patch.wastePct);
    if (!Number.isFinite(wastePct) || wastePct < 0 || wastePct > 50) throw new ActionError("نسبة الهدر بين 0 و50.");
    const source = String(patch.source ?? "").trim().slice(0, 1000);
    if (source.length < 10) throw new ActionError("اكتب مصدر المعدل أو المرجع الهندسي (10 أحرف على الأقل).");
    const approved = !!patch.approved;

    const db = await getDb();
    const [current] = await db.select().from(schema.takeoffRates).where(eq(schema.takeoffRates.key, key)).limit(1);
    const version = (current?.version ?? base.version) + 1;
    const values = { params, wastePct, source, approved, version, updatedBy: user.id, updatedAt: new Date() };
    if (current) await db.update(schema.takeoffRates).set(values).where(eq(schema.takeoffRates.key, key));
    else await db.insert(schema.takeoffRates).values({ key, ...values });
    await db.insert(schema.takeoffRateHistory).values({
      key,
      version,
      snapshot: { params, wastePct, source, approved },
      note: String(patch.note ?? "").trim().slice(0, 500) || null,
      changedBy: user.id,
    });
    await audit(user.id, "takeoff.rate_updated", "takeoff_rate", key, { version, approved });
    refresh();
    return {};
  });
}

/** إرجاع المعدل إلى قيمته الابتدائية — كإصدار جديد مع بقاء السجل */
export async function resetRate(key: string) {
  return run(async () => {
    const base = defaultRates.find((r) => r.key === key);
    if (!base) throw new ActionError("المعدل غير موجود");
    const res = await saveRate(key, {
      params: Object.fromEntries(base.params.map((p) => [p.key, p.value])),
      wastePct: base.wastePct,
      source: base.source,
      approved: false,
      note: "إرجاع إلى القيمة الابتدائية",
    });
    if (!res.ok) throw new ActionError(res.error);
    return {};
  });
}
