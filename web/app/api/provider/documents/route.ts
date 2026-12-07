import { randomUUID } from "node:crypto";
import { and, count, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { putObject, storageDriver } from "@/lib/storage";
import { DOC_KINDS, providerContext } from "@/lib/market/provider-account";
import { audit } from "@/lib/audit";

const MAX_MB = 10;
const MAX_DOCS = 15;

/** الصيغ المقبولة: يُفحص محتوى الملف الفعلي لا الامتداد فقط */
const TYPES = [
  { ext: "pdf", mime: "application/pdf", magic: (b: Uint8Array) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 },
  { ext: "png", mime: "image/png", magic: (b: Uint8Array) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { ext: "jpg", mime: "image/jpeg", magic: (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: "jpeg", mime: "image/jpeg", magic: (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
];

/** رفع وثيقة تحقق لمقدم الخدمة (خاصة — لا تظهر للجمهور) */
export async function POST(request: Request) {
  const fail = (message: string, status = 400) => Response.json({ error: message }, { status });
  if (storageDriver() === "none") return fail("خدمة تخزين الملفات غير مفعّلة حالياً.", 503);
  const user = await getCurrentUser();
  if (!user?.phone) return fail("سجّل الدخول أولاً.", 401);
  const ctx = await providerContext(user);
  if (ctx.kind === "none") return fail("أكمل إنشاء ملف مقدم الخدمة أولاً.", 403);
  if (!ctx.canEdit) return fail("صلاحيتك لا تسمح برفع الوثائق.", 403);
  const ownerType = ctx.kind;
  const ownerId = ctx.kind === "engineer" ? user.id : ctx.companyId;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("تعذر قراءة الملف.");
  }
  const kind = String(form.get("kind") ?? "");
  if (!(kind in DOC_KINDS[ownerType])) return fail("اختر نوع الوثيقة.");
  const file = form.get("file");
  if (!(file instanceof File)) return fail("اختر الملف.");
  const name = file.name.replace(/[\/\\:*?"<>|\u0000-\u001f]/g, "_").slice(0, 180) || "document";
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const spec = TYPES.find((t) => t.ext === ext);
  if (!spec) return fail("ارفع ملف PDF أو صورة JPG/PNG.");
  if (file.size <= 0) return fail("الملف فارغ.");
  if (file.size > MAX_MB * 1024 * 1024) return fail(`حجم الملف أكبر من ${MAX_MB} ميغابايت.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!spec.magic(bytes.subarray(0, 8))) return fail("محتوى الملف لا يطابق صيغته.");

  const db = await getDb();
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.verificationDocuments)
    .where(and(eq(schema.verificationDocuments.ownerType, ownerType), eq(schema.verificationDocuments.ownerId, ownerId), isNull(schema.verificationDocuments.archivedAt)));
  if (n >= MAX_DOCS) return fail("وصلت إلى الحد الأقصى لعدد الوثائق. أخفِ وثيقة قديمة أولاً.");

  const key = `verification/${ownerType}/${ownerId}/${randomUUID()}.${spec.ext}`;
  await putObject(key, bytes, spec.mime);
  const [row] = await db
    .insert(schema.verificationDocuments)
    .values({ ownerType, ownerId, kind, fileName: name, storageKey: key, mime: spec.mime, size: file.size, uploadedBy: user.id })
    .returning({ id: schema.verificationDocuments.id });
  await audit(user.id, "provider.document_uploaded", "verification_document", row.id, { kind, size: file.size });
  return Response.json({ id: row.id });
}
