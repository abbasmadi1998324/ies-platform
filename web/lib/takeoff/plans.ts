import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/session";
import { extOf, fileSpecs } from "@/lib/storage/file-kinds";

/** المخطط المعماري لمسار «بمخططات محدودة»: الصيغ المقبولة والحدود والصلاحيات */

export const PLAN_MAX_MB = 20;
/** حد الصورة التي تُرسل للقراءة الآلية (حد واجهة Claude للصورة الواحدة) */
export const AI_IMAGE_MAX_MB = 5;
export const MAX_EXTRACTIONS_PER_PLAN = 3;
export const MAX_PLANS_PER_DAY = 20;

const kinds = [...fileSpecs.drawing.types, ...fileSpecs.image.types];

export function planSpec(name: string) {
  const ext = extOf(name);
  const spec = kinds.find((t) => t.ext === ext);
  if (!spec) return null;
  const kind = ext === "pdf" ? ("pdf" as const) : ext === "dwg" || ext === "dxf" ? ("dwg" as const) : ("image" as const);
  return { ...spec, kind };
}

export const planKindOf = (mime: string) => (mime === "application/pdf" ? "pdf" : mime.startsWith("image/vnd.") ? "dwg" : "image");

/** المخطط لصاحبه أو للإدارة */
export async function getPlan(user: CurrentUser, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const [row] = await db
    .select()
    .from(schema.takeoffPlans)
    .where(user.role === "admin" ? eq(schema.takeoffPlans.id, id) : and(eq(schema.takeoffPlans.id, id), eq(schema.takeoffPlans.ownerId, user.id)))
    .limit(1);
  return row ?? null;
}
