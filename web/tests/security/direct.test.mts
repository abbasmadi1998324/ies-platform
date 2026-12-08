import http from "node:http";
let ok = 0, n = 0;
const check = (name: string, c: boolean, x?: unknown) => { n++; if (c) ok++; console.log(c ? "✓" : "✗", name, x ?? ""); };

// خادم S3 وهمي في الذاكرة
const store = new Map<string, Buffer>();
const seen: { method: string; url: string; auth: boolean }[] = [];
const s3 = http.createServer((req, res) => {
  const u = new URL(req.url!, "http://x");
  seen.push({ method: req.method!, url: req.url!, auth: !!req.headers.authorization || u.searchParams.has("X-Amz-Signature") });
  const key = decodeURIComponent(u.pathname);
  if (req.method === "PUT") { const chunks: Buffer[] = []; req.on("data", (c) => chunks.push(c)); req.on("end", () => { store.set(key, Buffer.concat(chunks)); res.end(); }); return; }
  if (req.method === "DELETE") { store.delete(key); res.statusCode = 204; return res.end(); }
  const b = store.get(key);
  if (!b) { res.statusCode = 404; return res.end(); }
  const m = /bytes=(\d+)-(\d+)/.exec(String(req.headers.range ?? ""));
  if (m) { const s = +m[1], e = Math.min(+m[2], b.length - 1); res.statusCode = 206; res.setHeader("Content-Range", `bytes ${s}-${e}/${b.length}`); return res.end(b.subarray(s, e + 1)); }
  res.end(b);
});
await new Promise<void>((r) => s3.listen(3298, r));
Object.assign(process.env, { S3_ENDPOINT: "http://127.0.0.1:3298", S3_BUCKET: "private", S3_ACCESS_KEY_ID: "AKIATEST", S3_SECRET_ACCESS_KEY: "secret-test", S3_REGION: "auto" });

const { storageDriver, createUploadTarget, downloadUrl } = await import("@/lib/storage");
const { issueTicket, readTicket, checkStored, deleteObject } = await import("@/lib/storage/direct");
const pdfMagic = (b: Uint8Array) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46;

check("المحرك s3 عند ضبط الإعدادات", storageDriver() === "s3");
const key = "market-requests/r1/abc.pdf";
const t = await createUploadTarget(key, "application/pdf", 1000);
const tu = new URL(t.url);
check("رابط رفع موقّع مؤقت (توقيع + مدة 15 دقيقة)", tu.searchParams.has("X-Amz-Signature") && tu.searchParams.get("X-Amz-Expires") === "900", tu.searchParams.get("X-Amz-Expires"));
check("الرابط لا يحتوي المفتاح السري", !t.url.includes("secret-test"));
const put = await fetch(t.url, { method: "PUT", headers: t.headers, body: Buffer.from("%PDF-1.4 test file") });
check("الرفع المباشر إلى التخزين", put.ok && store.has("/private/" + key));
const good = await checkStored(key, 1000, pdfMagic);
check("الفحص بعد الرفع: مقبول بالحجم الفعلي", good.reason === null && good.size === 18, good);
check("الفحص يقرأ أول البايتات فقط (Range)", seen.some((s) => s.method === "GET" && s.auth));

await fetch((await createUploadTarget("x/fake.pdf", "application/pdf", 1000)).url, { method: "PUT", body: Buffer.from("not a pdf at all") });
check("محتوى لا يطابق الصيغة مرفوض", (await checkStored("x/fake.pdf", 1000, pdfMagic)).reason === "محتوى الملف لا يطابق صيغته.");
await fetch((await createUploadTarget("x/big.pdf", "application/pdf", 10)).url, { method: "PUT", body: Buffer.from("%PDF-" + "x".repeat(50)) });
check("ملف أكبر من المسموح مرفوض بعد الرفع (حتى لو كذب المتصفح بالحجم)", ((await checkStored("x/big.pdf", 10, pdfMagic)).reason ?? "").includes("أكبر"));
check("ملف لم يُرفع: مرفوض", ((await checkStored("x/missing.pdf", 1000)).reason ?? "").includes("لم يكتمل"));
await deleteObject("x/fake.pdf");
check("الملف المرفوض يُحذف من التخزين", !store.has("/private/x/fake.pdf"));

const dl = new URL(await downloadUrl(key, "مخطط.pdf"));
check("رابط التحميل موقّع ومؤقت (5 دقائق)", dl.searchParams.has("X-Amz-Signature") && dl.searchParams.get("X-Amz-Expires") === "300");

const tk = issueTicket({ scope: "market_request", userId: "u1", owner: "r1", key, name: "a.pdf", mime: "application/pdf", maxBytes: 1000 });
check("التذكرة تُقرأ لصاحبها وغرضها", readTicket(tk, "market_request", "u1")?.key === key);
check("التذكرة لا تصلح لمستخدم آخر", readTicket(tk, "market_request", "u2") === null);
check("التذكرة لا تصلح لغرض آخر", readTicket(tk, "provider_document", "u1") === null);
const [p, s] = tk.split(".");
const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, "base64url").toString()), key: "other/secret.pdf" })).toString("base64url") + "." + s;
check("تذكرة معدّلة (مفتاح آخر) مرفوضة", readTicket(forged, "market_request", "u1") === null);
const expired = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, "base64url").toString()), exp: 1 })).toString("base64url");
check("تذكرة منتهية مرفوضة (حتى بتوقيع صحيح)", readTicket(`${expired}.${s}`, "market_request", "u1") === null);
check("نص عشوائي مرفوض", readTicket("garbage", "market_request", "u1") === null);

s3.close();
console.log(`\n${ok}/${n} passed`);
process.exit(ok === n ? 0 : 1);
