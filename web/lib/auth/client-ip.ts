/**
 * تحديد عنوان IP الحقيقي للعميل لاستخدامه في حدود المحاولات وسجل الجلسات.
 *
 * المشكلة: ترويسة X-Forwarded-For يرسلها العميل نفسه، فأخذ أول قيمة منها يسمح بتزويرها وتجاوز حدود الـ IP.
 * وNext.js يملأ هذه الترويسة بعنوان المقبس فقط إذا كانت غائبة (لا يضيف إليها).
 *
 * القاعدة:
 * 1. TRUSTED_IP_HEADER (اختياري): ترويسة تضعها منصة الاستضافة ولا يستطيع العميل تزويرها،
 *    مثل do-connecting-ip في DigitalOcean App Platform أو cf-connecting-ip خلف Cloudflare. لها الأولوية.
 * 2. وإلا X-Forwarded-For مقروءة من اليمين: كل بروكسي موثوق يضيف عنواناً في آخرها،
 *    فعنوان العميل هو القيمة رقم TRUSTED_PROXY_HOPS من اليمين (الافتراضي 1 = آخر قيمة).
 *    ما على يسارها كتبه العميل ولا يُعتمد عليه.
 * 3. أي قيمة ليست عنوان IP صالح الشكل تُهمل (لا تُستخدم مفتاحاً لحدود المحاولات).
 */

const IP_RE = /^[0-9a-fA-F:.]{2,45}$/;

const clean = (v: string | null | undefined): string | null => {
  const s = (v ?? "").trim().replace(/^\[|\]$/g, "");
  return IP_RE.test(s) ? s : null;
};

export function proxyHops(raw = process.env.TRUSTED_PROXY_HOPS): number {
  const n = Number(raw ?? "");
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : 1;
}

export function resolveClientIp(
  get: (name: string) => string | null,
  env: Record<string, string | undefined> = process.env,
): string | null {
  const header = env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (header) {
    const v = clean(get(header));
    if (v) return v;
  }
  const chain = (get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!chain.length) return null;
  const hops = proxyHops(env.TRUSTED_PROXY_HOPS);
  return clean(chain[Math.max(0, chain.length - hops)]);
}
