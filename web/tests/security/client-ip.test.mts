// عنوان العميل لحدود المحاولات: لا يُقبل عنوان يكتبه العميل في X-Forwarded-For
import { resolveClientIp } from "@/lib/auth/client-ip";
let ok = 0, n = 0;
const check = (name: string, c: boolean, x?: unknown) => { n++; if (c) ok++; console.log(c ? "✓" : "✗", name, x ?? ""); };
const H = (h: Record<string, string>) => (name: string) => h[name] ?? null;

// بلا إعداد (بروكسي واحد): آخر قيمة هي التي أضافها البروكسي
check("قيمة واحدة (يملؤها Next من المقبس) تُستخدم", resolveClientIp(H({ "x-forwarded-for": "10.0.0.7" }), {}) === "10.0.0.7");
check("قيمة مزوّرة على اليسار تُهمل والعنوان الحقيقي من اليمين", resolveClientIp(H({ "x-forwarded-for": "1.2.3.4, 203.0.113.9" }), {}) === "203.0.113.9");
const rotated = new Set(Array.from({ length: 20 }, (_, i) => resolveClientIp(H({ "x-forwarded-for": `9.9.9.${i}, 203.0.113.9` }), {})));
check("تدوير القيمة المزوّرة لا يغيّر العنوان المحسوب (يبقى الحد فعالاً)", rotated.size === 1 && rotated.has("203.0.113.9"), [...rotated]);
check("x-real-ip وحدها لا يُوثق بها", resolveClientIp(H({ "x-real-ip": "5.5.5.5" }), {}) === null);

// بروكسيان موثوقان
check("TRUSTED_PROXY_HOPS=2: القيمة الثانية من اليمين", resolveClientIp(H({ "x-forwarded-for": "1.2.3.4, 198.51.100.4, 10.0.0.2" }), { TRUSTED_PROXY_HOPS: "2" }) === "198.51.100.4");
check("سلسلة أقصر من عدد البروكسيات: أقصى اليسار", resolveClientIp(H({ "x-forwarded-for": "198.51.100.4" }), { TRUSTED_PROXY_HOPS: "3" }) === "198.51.100.4");
check("قيمة غير صالحة لـ TRUSTED_PROXY_HOPS تعود إلى 1", resolveClientIp(H({ "x-forwarded-for": "1.2.3.4, 203.0.113.9" }), { TRUSTED_PROXY_HOPS: "abc" }) === "203.0.113.9");

// ترويسة المنصة (DigitalOcean)
const DO = { TRUSTED_IP_HEADER: "do-connecting-ip" };
check("ترويسة المنصة لها الأولوية على X-Forwarded-For", resolveClientIp(H({ "do-connecting-ip": "203.0.113.50", "x-forwarded-for": "1.2.3.4" }), DO) === "203.0.113.50");
check("اسم الترويسة غير حساس لحالة الأحرف", resolveClientIp(H({ "do-connecting-ip": "203.0.113.50" }), { TRUSTED_IP_HEADER: "DO-Connecting-IP" }) === "203.0.113.50");
check("غياب ترويسة المنصة: الرجوع إلى قاعدة اليمين", resolveClientIp(H({ "x-forwarded-for": "1.2.3.4, 203.0.113.9" }), DO) === "203.0.113.9");
check("IPv6 مقبول", resolveClientIp(H({ "do-connecting-ip": "2001:db8::1" }), DO) === "2001:db8::1");

// قيم عبثية لا تصبح مفاتيح لحدود المحاولات
check("قيمة ليست IP تُهمل", resolveClientIp(H({ "x-forwarded-for": "<script>, not-an-ip" }), {}) === null);
check("قيمة طويلة تُهمل", resolveClientIp(H({ "do-connecting-ip": "1".repeat(80) }), DO) === null);
check("بلا ترويسات: null", resolveClientIp(H({}), {}) === null);

console.log(`\n${ok}/${n} passed`);
process.exit(ok === n ? 0 : 1);
