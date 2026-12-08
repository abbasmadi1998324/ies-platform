import { randomUUID } from "node:crypto";
import { and, count, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { putObject, storageDriver } from "@/lib/storage";
import { matchSpec } from "@/lib/storage/file-kinds";
import { FILE_STATUSES, getRequestRow } from "@/lib/market/requests";
import { audit } from "@/lib/audit";

const MAX_FILES = 20;
const KINDS = ["drawing", "image", "sheet", "doc"] as const;

/** رفع ملف لطلب في السوق (صاحب الطلب فقط، ويُسمح لحساب الضيف قبل الإرسال) */
export async function POST(request: Request, ctx: RouteContext<"/api/market/requests/[id]/files">) {
  const fail = (message: string, status = 400) => Response.json({ error: message }, { status });
  if (storageDriver() === "none") return fail("خدمة تخزين الملفات غير مفعّلة حالياً.", 503);
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return fail("انتهت الجلسة. افتح الطلب من جديد.", 401);
  const row = await getRequestRow(id);
  if (!row || row.request.clientId !== user.id) return fail("الطلب غير موجود.", 404);
  if (!FILE_STATUSES.includes(row.request.status)) return fail("لا يمكن إضافة ملفات للطلب في حالته الحالية.", 409);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("تعذر قراءة الملف.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return fail("اختر الملف.");
  const name = file.name.replace(/[\/\:*?"<>|\u0000-\u001f]/g, "_").slice(0, 180) || "file";
  const match = matchSpec([...KINDS], name);
  if (!match) return fail("صيغة غير مدعومة. المقبول: PDF، DWG، DXF، صور، Excel، Word.");
  if (file.size <= 0) return fail("الملف فارغ.");
  if (file.size > match.maxBytes) return fail(`حجم الملف أكبر من المسموح (${Math.round(match.maxBytes / 1048576)} ميغابايت).`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (match.spec.magic && !match.spec.magic(bytes.subarray(0, 64))) return fail("محتوى الملف لا يطابق صيغته.");

  const db = await getDb();
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.marketRequestFiles)
    .where(and(eq(schema.marketRequestFiles.requestId, id), isNull(schema.marketRequestFiles.archivedAt)));
  if (n >= MAX_FILES) return fail(`الحد الأقصى ${MAX_FILES} ملفاً للطلب.`);

  const key = `market-requests/${id}/${randomUUID()}.${match.spec.ext}`;
  await putObject(key, bytes, match.spec.mime);
  const [f] = await db
    .insert(schema.marketRequestFiles)
    .values({ requestId: id, fileName: name, storageKey: key, mime: match.spec.mime, size: file.size, uploadedBy: user.id })
    .returning({ id: schema.marketRequestFiles.id });
  await audit(user.id, "market_request.file_uploaded", "market_request_file", f.id, { requestId: id, size: file.size });
  return Response.json({ id: f.id });
}
