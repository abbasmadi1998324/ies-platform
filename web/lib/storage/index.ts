import { appSecret } from "@/lib/env";
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, open, stat } from "node:fs/promises";
import path from "node:path";
import { AwsClient } from "aws4fetch";

/**
 * التخزين الخاص للملفات.
 * - s3: أي خدمة متوافقة مع S3 (Supabase Storage، Cloudflare R2، AWS S3) — للإنتاج.
 *   الرفع والتحميل بروابط موقّعة مؤقتة مباشرة بين المتصفح والتخزين.
 * - local: مجلد خاص web/.data/uploads — للتطوير فقط.
 */

export type UploadTarget = { url: string; method: "PUT"; headers: Record<string, string> };

const UPLOAD_TTL = 15 * 60; // ثانية
const DOWNLOAD_TTL = 5 * 60;

function s3Config() {
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
  if (S3_ENDPOINT && S3_BUCKET && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY) {
    return {
      endpoint: S3_ENDPOINT.replace(/\/$/, ""),
      bucket: S3_BUCKET,
      client: new AwsClient({
        accessKeyId: S3_ACCESS_KEY_ID,
        secretAccessKey: S3_SECRET_ACCESS_KEY,
        region: process.env.S3_REGION ?? "auto",
        service: "s3",
      }),
    };
  }
  return null;
}

export function storageDriver(): "s3" | "local" | "none" {
  if (s3Config()) return "s3";
  if (process.env.NODE_ENV !== "production" || process.env.ALLOW_LOCAL_STORAGE === "true") return "local";
  return "none";
}

const objectUrl = (cfg: NonNullable<ReturnType<typeof s3Config>>, key: string) =>
  `${cfg.endpoint}/${cfg.bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;

/* ───────────── المحلي ───────────── */

// LOCAL_STORAGE_DIR: مجلد بديل للتخزين المحلي (لعزل بيئة الاختبار عن ملفات التطوير)
const LOCAL_ROOT = process.env.LOCAL_STORAGE_DIR ? path.resolve(process.env.LOCAL_STORAGE_DIR) : path.join(process.cwd(), ".data", "uploads");
const secret = () => appSecret();

export function localPath(key: string) {
  const full = path.resolve(LOCAL_ROOT, key);
  if (!full.startsWith(path.resolve(LOCAL_ROOT) + path.sep)) throw new Error("invalid key");
  return full;
}

export function signLocal(key: string, purpose: "put" | "get", maxBytes = 0) {
  const exp = Math.floor(Date.now() / 1000) + (purpose === "put" ? UPLOAD_TTL : DOWNLOAD_TTL);
  const payload = `${purpose}|${key}|${exp}|${maxBytes}`;
  const sig = createHmac("sha256", secret()).update(payload).digest("base64url");
  return new URLSearchParams({ key, exp: String(exp), max: String(maxBytes), sig }).toString();
}

export function verifyLocal(params: URLSearchParams, purpose: "put" | "get") {
  const key = params.get("key") ?? "";
  const exp = Number(params.get("exp"));
  const max = Number(params.get("max") ?? 0);
  const sig = params.get("sig") ?? "";
  if (!key || !exp || exp < Date.now() / 1000) return null;
  const expected = createHmac("sha256", secret()).update(`${purpose}|${key}|${exp}|${max}`).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return { key, maxBytes: max };
}

export async function ensureLocalDir(key: string) {
  await mkdir(path.dirname(localPath(key)), { recursive: true });
}

/* ───────────── الواجهة الموحدة ───────────── */

export async function createUploadTarget(key: string, mime: string, maxBytes: number): Promise<UploadTarget> {
  const cfg = s3Config();
  if (cfg) {
    const url = new URL(objectUrl(cfg, key));
    url.searchParams.set("X-Amz-Expires", String(UPLOAD_TTL));
    const signed = await cfg.client.sign(new Request(url, { method: "PUT", headers: { "Content-Type": mime } }), {
      aws: { signQuery: true },
    });
    return { url: signed.url, method: "PUT", headers: { "Content-Type": mime } };
  }
  if (storageDriver() === "local") {
    return { url: `/api/uploads/local?${signLocal(key, "put", maxBytes)}`, method: "PUT", headers: { "Content-Type": mime } };
  }
  throw new Error("STORAGE_NOT_CONFIGURED");
}

/** حجم الملف المخزّن وأول بايتاته (للتحقق من نوعه الفعلي) */
export async function inspectObject(key: string): Promise<{ size: number; head: Uint8Array } | null> {
  const cfg = s3Config();
  if (cfg) {
    const res = await cfg.client.fetch(objectUrl(cfg, key), { headers: { Range: "bytes=0-63" } });
    if (!res.ok) return null;
    const range = res.headers.get("content-range"); // bytes 0-63/12345
    const size = range ? Number(range.split("/")[1]) : Number(res.headers.get("content-length"));
    return { size, head: new Uint8Array(await res.arrayBuffer()) };
  }
  try {
    const p = localPath(key);
    const { size } = await stat(p);
    const fh = await open(p, "r");
    const buf = Buffer.alloc(64);
    const { bytesRead } = await fh.read(buf, 0, 64, 0);
    await fh.close();
    return { size, head: new Uint8Array(buf.subarray(0, bytesRead)) };
  } catch {
    return null;
  }
}

/** رابط تحميل موقّع مؤقت */
export async function downloadUrl(key: string, fileName: string): Promise<string> {
  const disposition = `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`;
  const cfg = s3Config();
  if (cfg) {
    const url = new URL(objectUrl(cfg, key));
    url.searchParams.set("X-Amz-Expires", String(DOWNLOAD_TTL));
    url.searchParams.set("response-content-disposition", disposition);
    const signed = await cfg.client.sign(new Request(url, { method: "GET" }), { aws: { signQuery: true } });
    return signed.url;
  }
  return `/api/uploads/local?${signLocal(key, "get")}&name=${encodeURIComponent(fileName)}`;
}

/** حفظ ملف يولّده الخادم نفسه (مثل ملف PDF للعقد) */
export async function putObject(key: string, body: Uint8Array, mime: string): Promise<void> {
  const cfg = s3Config();
  if (cfg) {
    const res = await cfg.client.fetch(objectUrl(cfg, key), {
      method: "PUT",
      headers: { "Content-Type": mime, "Content-Length": String(body.byteLength) },
      body: body as unknown as BodyInit,
    });
    if (!res.ok) throw new Error(`STORAGE_PUT_FAILED ${res.status}`);
    return;
  }
  if (storageDriver() !== "local") throw new Error("STORAGE_NOT_CONFIGURED");
  const { writeFile } = await import("node:fs/promises");
  await ensureLocalDir(key);
  await writeFile(localPath(key), body);
}

/** قراءة ملف مخزّن كاملاً (للمعالجة على الخادم، مثل قراءة المخطط آلياً) */
export async function getObjectBytes(key: string): Promise<Uint8Array | null> {
  const cfg = s3Config();
  if (cfg) {
    const res = await cfg.client.fetch(objectUrl(cfg, key));
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  }
  if (storageDriver() !== "local") return null;
  try {
    const { readFile } = await import("node:fs/promises");
    return new Uint8Array(await readFile(localPath(key)));
  } catch {
    return null;
  }
}
