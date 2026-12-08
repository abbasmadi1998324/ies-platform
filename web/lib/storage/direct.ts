import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { rm } from "node:fs/promises";
import { AwsClient } from "aws4fetch";
import { appSecret } from "@/lib/env";
import { inspectObject, localPath, storageDriver } from "@/lib/storage";

/**
 * الرفع المباشر إلى التخزين (بدون مرور الملف عبر خادم التطبيق — لا يخضع لحد حجم الطلب 4.5MB في الاستضافة).
 *
 * 1) start: الخادم يتحقق من الصلاحية والنوع والحجم ويصدر رابط رفع موقّعاً مؤقتاً + «تذكرة» موقّعة.
 * 2) المتصفح يرفع الملف مباشرة إلى التخزين (PUT).
 * 3) finish: الخادم يتحقق من التذكرة، ثم يقرأ الحجم الفعلي وأول البايتات من التخزين ويتحقق من النوع الحقيقي،
 *    ولا يُسجَّل الملف إلا إذا نجح الفحص. الملف المرفوض يُحذف من التخزين.
 *
 * التذكرة لا تُقبل إلا من المستخدم نفسه وللغرض نفسه، وتنتهي بعد 20 دقيقة.
 */

export type UploadScope = "market_request" | "provider_document" | "takeoff_plan" | "workspace_file";
export type Ticket = {
  scope: UploadScope;
  userId: string;
  /** معرّف الجهة المالكة (الطلب/الملف/الحساب) */
  owner: string;
  key: string;
  name: string;
  mime: string;
  maxBytes: number;
  /** بيانات إضافية خاصة بالغرض (مثل نوع الوثيقة) */
  extra?: string;
  exp: number;
};

const TICKET_TTL_S = 20 * 60;

const sign = (payload: string) => createHmac("sha256", `${appSecret()}|upload-ticket`).update(payload).digest("base64url");

export function issueTicket(t: Omit<Ticket, "exp">): string {
  const payload = Buffer.from(JSON.stringify({ ...t, exp: Math.floor(Date.now() / 1000) + TICKET_TTL_S })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function readTicket(token: string, scope: UploadScope, userId: string): Ticket | null {
  if (typeof token !== "string" || token.length > 4000) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(payload));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  let t: Ticket;
  try {
    t = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Ticket;
  } catch {
    return null;
  }
  if (t.scope !== scope || t.userId !== userId || !t.exp || t.exp < Date.now() / 1000) return null;
  return t;
}

/** فحص الملف بعد وصوله للتخزين: الحجم الفعلي والمحتوى. يعيد سبب الرفض أو null */
export async function checkStored(key: string, maxBytes: number, magic?: (head: Uint8Array) => boolean) {
  const info = await inspectObject(key);
  if (!info) return { reason: "لم يكتمل رفع الملف. أعد المحاولة.", size: 0 };
  if (info.size <= 0) return { reason: "الملف فارغ.", size: 0 };
  if (info.size > maxBytes) return { reason: `حجم الملف أكبر من المسموح (${Math.round(maxBytes / 1048576)} ميغابايت).`, size: info.size };
  if (magic && !magic(info.head)) return { reason: "محتوى الملف لا يطابق صيغته.", size: info.size };
  return { reason: null, size: info.size };
}

/** حذف ملف من التخزين (للملفات المرفوضة بعد الفحص) */
export async function deleteObject(key: string) {
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
  if (S3_ENDPOINT && S3_BUCKET && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY) {
    const client = new AwsClient({ accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY, region: process.env.S3_REGION ?? "auto", service: "s3" });
    const url = `${S3_ENDPOINT.replace(/\/$/, "")}/${S3_BUCKET}/${key.split("/").map(encodeURIComponent).join("/")}`;
    await client.fetch(url, { method: "DELETE" }).catch(() => undefined);
    return;
  }
  if (storageDriver() === "local") await rm(localPath(key), { force: true }).catch(() => undefined);
}
