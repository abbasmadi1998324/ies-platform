/**
 * رفع ملف مباشرة إلى التخزين: start (من الخادم) ← PUT مباشر بالرابط الموقّع ← finish (فحص وتسجيل على الخادم).
 * الملف لا يمر عبر خادم التطبيق، فلا يخضع لحد حجم الطلب في الاستضافة.
 */
type Fail = { ok: false; error: string };
type Started = { ok: true; target: { url: string; method: "PUT"; headers: Record<string, string> }; ticket: string };

export function putWithProgress(url: string, file: File, headers: Record<string, string>, onProgress?: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    if (onProgress) xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.status === 413 ? "الملف أكبر من الحد المسموح." : "تعذّر رفع الملف إلى التخزين.")));
    xhr.onerror = () => reject(new Error("انقطع الاتصال أثناء الرفع."));
    xhr.send(file);
  });
}

export async function directUpload<R extends { ok: true }>(
  file: File,
  start: () => Promise<Started | Fail>,
  finish: (ticket: string) => Promise<R | Fail>,
  onProgress?: (p: number) => void,
): Promise<R> {
  const s = await start();
  if (!s.ok) throw new Error(s.error);
  await putWithProgress(s.target.url, file, s.target.headers, onProgress);
  const f = await finish(s.ticket);
  if (!f.ok) throw new Error((f as Fail).error);
  return f as R;
}
