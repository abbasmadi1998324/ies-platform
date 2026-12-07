import { randomUUID } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { getOrCreateGuest } from "@/lib/auth/guest";
import { otpRequired } from "@/lib/auth/mode";
import { putObject, storageDriver } from "@/lib/storage";
import { MAX_PLANS_PER_DAY, PLAN_MAX_MB, planSpec } from "@/lib/takeoff/plans";
import { audit } from "@/lib/audit";

/**
 * رفع المخطط المعماري لمسار «حصر كميات بمخططات محدودة».
 * يتحقق من الصيغة الفعلية للملف (وليس الامتداد فقط) ويحفظه في التخزين الخاص.
 */
export async function POST(request: Request) {
  const fail = (message: string, status = 400) => Response.json({ error: message }, { status });
  if (storageDriver() === "none") return fail("خدمة تخزين الملفات غير مفعّلة حالياً.", 503);

  const user = (await getCurrentUser()) ?? (otpRequired() ? null : await getOrCreateGuest());
  if (!user) return fail("سجّل الدخول برقم هاتفك لرفع المخطط.", 401);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("تعذر قراءة الملف.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return fail("اختر ملف المخطط المعماري.");
  const name = file.name.replace(/[\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 180) || "plan";
  const spec = planSpec(name);
  if (!spec) return fail("صيغة غير مقبولة. ارفع PDF أو صورة (JPG، PNG، WEBP) أو DWG/DXF.");
  if (file.size <= 0) return fail("الملف فارغ.");
  if (file.size > PLAN_MAX_MB * 1024 * 1024) return fail(`حجم الملف أكبر من ${PLAN_MAX_MB} ميغابايت.`);

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (spec.magic && !spec.magic(bytes.subarray(0, 64))) return fail("محتوى الملف لا يطابق صيغته. تأكد من أن الملف مخطط سليم.");

  const db = await getDb();
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.takeoffPlans)
    .where(and(eq(schema.takeoffPlans.ownerId, user.id), gt(schema.takeoffPlans.createdAt, new Date(Date.now() - 24 * 3600 * 1000))));
  if (n >= MAX_PLANS_PER_DAY) return fail("وصلت إلى الحد اليومي لرفع المخططات. حاول غداً.", 429);

  const key = `takeoff-plans/${user.id}/${randomUUID()}.${spec.ext}`;
  await putObject(key, bytes, spec.mime);
  const [row] = await db
    .insert(schema.takeoffPlans)
    .values({ ownerId: user.id, fileName: name, mime: spec.mime, size: file.size, storageKey: key })
    .returning({ id: schema.takeoffPlans.id });
  await audit(user.id, "takeoff.plan_uploaded", "takeoff_plan", row.id, { size: file.size, kind: spec.kind });
  return Response.json({ id: row.id, name, size: file.size, kind: spec.kind });
}
