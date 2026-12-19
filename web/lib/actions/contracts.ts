"use server";

import { createHash } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { getOrCreateGuest } from "@/lib/auth/guest";
import { otpRequired } from "@/lib/auth/mode";
import { applyContact, type ContactInput } from "@/lib/auth/contact";
import { ActionError } from "@/lib/requests/core";
import { audit } from "@/lib/audit";
import { putObject } from "@/lib/storage";
import { specTypeInfo } from "@/lib/contracts/library";
import { houseTypeInfo } from "@/lib/contracts/house";
import { isSpec, normalizeSpec, validateSpec, type Issue, type SpecData } from "@/lib/contracts/spec";
import { renderSpecHtml } from "@/lib/contracts/render-spec";
import { generateContractPdf, PdfUnavailableError } from "@/lib/contracts/pdf";
import { run } from "./result";

const MAX_DATA_BYTES = 300_000;

async function loadOwned(user: CurrentUser, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ActionError("العقد غير موجود");
  const db = await getDb();
  const [row] = await db
    .select()
    .from(schema.contracts)
    .where(and(eq(schema.contracts.id, id), eq(schema.contracts.ownerId, user.id)))
    .limit(1);
  if (!row) throw new ActionError("العقد غير موجود");
  return row;
}

const LEGACY = "هذا العقد أُعدّ بالنظام السابق ولا يمكن تعديله. أنشئ عقداً جديداً.";

function contractTitle(d: SpecData) {
  const type = (d.mode === "house" ? houseTypeInfo(d.type)?.title : specTypeInfo(d.type)?.label) ?? "عقد";
  const where = d.project.name?.trim() || d.parties.second.name?.trim() || d.project.address?.trim();
  return (where ? `${type} — ${where}` : type).slice(0, 200);
}

/** حفظ مسودة العقد — بدء عقد جديد لا يتطلب الدخول */
export async function saveContractDraft(input: { id?: string; data: unknown; step: number }) {
  return run<{ id: string }>(async () => {
    const data = normalizeSpec(input.data);
    if (!data.type) throw new ActionError("اختر نوع العقد أولاً.");
    if (JSON.stringify(data).length > MAX_DATA_BYTES) throw new ActionError("حجم بيانات العقد كبير جداً.");
    const step = Math.max(0, Math.min(10, Math.floor(Number(input.step) || 0)));
    const db = await getDb();

    if (!input.id) {
      const current = await getCurrentUser();
      const user = current ?? (otpRequired() ? null : await getOrCreateGuest());
      if (!user) throw new ActionError("سجّل الدخول لحفظ العقد.");
      const [created] = await db
        .insert(schema.contracts)
        .values({ ownerId: user.id, type: data.type, data, title: contractTitle(data), currentStep: step })
        .returning({ id: schema.contracts.id });
      await audit(user.id, "contract.draft_created", "contract", created.id, { type: data.type });
      return { id: created.id };
    }

    const user = await getCurrentUser();
    if (!user) throw new ActionError("انتهت الجلسة. سجّل الدخول مجدداً.");
    const row = await loadOwned(user, input.id);
    if (!isSpec(row.data)) throw new ActionError(LEGACY);
    if (row.status !== "draft") throw new ActionError("هذا العقد صادر. اضغط «تعديل العقد» لفتحه للتعديل وإصدار نسخة جديدة.");
    await db
      .update(schema.contracts)
      .set({ data, type: data.type, title: contractTitle(data), currentStep: step, updatedAt: new Date() })
      .where(eq(schema.contracts.id, row.id));
    return { id: row.id };
  });
}

async function nextContractNumber() {
  const db = await getDb();
  const year = new Date().getFullYear();
  const [row] = await db
    .insert(schema.requestCounters)
    .values({ prefix: "CT", year, lastValue: 1 })
    .onConflictDoUpdate({
      target: [schema.requestCounters.prefix, schema.requestCounters.year],
      set: { lastValue: sql`${schema.requestCounters.lastValue} + 1` },
    })
    .returning();
  return `CT-${year}-${String(row.lastValue).padStart(5, "0")}`;
}

/** إصدار العقد: تحقق من أن كل البنود متفق عليها ← رقم ← ملف PDF ← نسخة محفوظة */
export async function issueContract(id: string, contact: ContactInput = {}) {
  return run<{ id: string; issues?: Issue[]; contactErrors?: Record<string, string>; version?: number }>(async () => {
    let user = await getCurrentUser();
    if (!user) throw new ActionError("انتهت الجلسة. سجّل الدخول مجدداً.");
    const row = await loadOwned(user, id);
    if (row.status !== "draft") throw new ActionError("هذا العقد صادر مسبقاً.");
    if (!isSpec(row.data)) throw new ActionError(LEGACY);
    const data = normalizeSpec(row.data);

    const issues = validateSpec(data);
    if (issues.length) return { id, issues };

    const claimed = await applyContact(user, contact, data.project.governorate ?? null);
    if ("errors" in claimed) return { id, contactErrors: claimed.errors };
    user = claimed.user;

    const db = await getDb();
    const number = row.number ?? (await nextContractNumber());
    let pdf: Uint8Array;
    let pages: number;
    try {
      ({ pdf, pages } = await generateContractPdf((o) => renderSpecHtml(data, o), number));
    } catch (e) {
      if (e instanceof PdfUnavailableError) throw new ActionError("توليد ملف PDF غير مفعّل على الخادم حالياً. تواصل مع إدارة المنصة.");
      throw e;
    }

    const [last] = await db
      .select({ version: schema.contractVersions.version })
      .from(schema.contractVersions)
      .where(eq(schema.contractVersions.contractId, id))
      .orderBy(desc(schema.contractVersions.version))
      .limit(1);
    const version = (last?.version ?? 0) + 1;
    const sha256 = createHash("sha256").update(pdf).digest("hex");
    const storageKey = `contracts/${id}/v${version}-${sha256.slice(0, 12)}.pdf`;
    await putObject(storageKey, pdf, "application/pdf");

    await db.insert(schema.contractVersions).values({
      contractId: id,
      version,
      storageKey,
      sha256,
      sizeBytes: pdf.byteLength,
      pages,
      snapshot: data,
      createdBy: user.id,
    });
    await db
      .update(schema.contracts)
      .set({ number, status: "issued", issuedAt: new Date(), updatedAt: new Date(), title: contractTitle(data) })
      .where(eq(schema.contracts.id, id));
    await audit(user.id, "contract.issued", "contract", id, { number, version, pages });
    refresh();
    return { id, version };
  });
}

/** فتح عقد صادر للتعديل — النسخ السابقة تبقى محفوظة كما هي */
export async function reopenContract(id: string) {
  return run(async () => {
    const user = await getCurrentUser();
    if (!user) throw new ActionError("انتهت الجلسة. سجّل الدخول مجدداً.");
    const row = await loadOwned(user, id);
    if (row.status !== "issued") return {};
    if (!isSpec(row.data)) throw new ActionError(LEGACY);
    const db = await getDb();
    await db.update(schema.contracts).set({ status: "draft", updatedAt: new Date() }).where(eq(schema.contracts.id, id));
    await audit(user.id, "contract.reopened", "contract", id);
    refresh();
    return {};
  });
}
