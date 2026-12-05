import { createReadStream } from "node:fs";
import { open, rm, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { ensureLocalDir, localPath, storageDriver, verifyLocal } from "@/lib/storage";

/**
 * التخزين المحلي (للتطوير فقط): رفع وتحميل بروابط موقّعة مؤقتة.
 * في الإنتاج يتم الرفع والتحميل مباشرة مع خدمة S3.
 */

export async function PUT(request: Request) {
  if (storageDriver() !== "local") return new Response("Not found", { status: 404 });
  const target = verifyLocal(new URL(request.url).searchParams, "put");
  if (!target || !request.body) return new Response("رابط الرفع غير صالح أو منتهي", { status: 403 });

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared && target.maxBytes && declared > target.maxBytes) {
    return new Response("الملف أكبر من الحد المسموح", { status: 413 });
  }

  const file = localPath(target.key);
  await ensureLocalDir(target.key);
  const fh = await open(file, "w");
  let written = 0;
  try {
    const reader = request.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      written += value.byteLength;
      if (target.maxBytes && written > target.maxBytes) {
        await reader.cancel();
        throw new Error("TOO_LARGE");
      }
      await fh.write(value);
    }
    await fh.close();
  } catch (error) {
    await fh.close().catch(() => {});
    await rm(file, { force: true });
    const tooLarge = error instanceof Error && error.message === "TOO_LARGE";
    return new Response(tooLarge ? "الملف أكبر من الحد المسموح" : "فشل الرفع", { status: tooLarge ? 413 : 500 });
  }
  return new Response(null, { status: 200 });
}

export async function GET(request: Request) {
  if (storageDriver() !== "local") return new Response("Not found", { status: 404 });
  const params = new URL(request.url).searchParams;
  const target = verifyLocal(params, "get");
  if (!target) return new Response("رابط التحميل غير صالح أو منتهي", { status: 403 });
  const file = localPath(target.key);
  try {
    const { size } = await stat(file);
    const name = params.get("name") ?? "file";
    const stream = Readable.toWeb(createReadStream(file)) as ReadableStream;
    return new Response(stream, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(size),
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("الملف غير موجود", { status: 404 });
  }
}
