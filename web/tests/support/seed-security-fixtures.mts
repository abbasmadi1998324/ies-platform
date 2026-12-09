// تجهيز حسابات اختبار الأمان داخل قاعدة اختبار معزولة فقط: حساب قديم بلا كلمة مرور، وحسابان غير موثّقين بكلمة مرور معروفة.
// يرفض العمل على قاعدة التطوير (web/.data/pglite) أو قاعدة خارجية. الخادم يجب أن يكون متوقفاً (PGlite لعملية واحدة).
// الاستخدام (من مجلد web):
//   PGLITE_DIR=<نسخة-معزولة> npx tsx --tsconfig tsconfig.json -r ./tests/support/server-only-stub.cjs tests/support/seed-security-fixtures.mts <ملف-الناتج.json>
import path from "node:path";
import { writeFileSync } from "node:fs";
import { randomInt } from "node:crypto";

const dir = process.env.PGLITE_DIR;
const devDir = path.resolve(process.cwd(), ".data", "pglite");
if (!dir) throw new Error("اضبط PGLITE_DIR على نسخة اختبار معزولة.");
if (path.resolve(dir) === devDir) throw new Error("مرفوض: هذه قاعدة التطوير. استخدم نسخة معزولة.");
if (process.env.DATABASE_URL) throw new Error("مرفوض: DATABASE_URL مضبوط. هذا السكربت لقاعدة PGlite معزولة فقط.");
const out = process.argv[2];
if (!out) throw new Error("حدّد ملف الناتج.");

const { getDb, schema } = await import("@/lib/db");
const { hashPassword } = await import("@/lib/auth/password");
const PW = process.env.E2E_USER_PASSWORD ?? "Test-pass-2026";
const local = () => "078" + String(randomInt(10_000_000, 99_999_999));
const e164 = (p: string) => "+964" + p.slice(1);

const db = await getDb();
const legacy = local();
const unverified = [local(), local()];
const now = new Date();
// حساب من النسخة السابقة: بلا كلمة مرور ولا نوع حساب ولا قبول شروط، ورقمه غير موثّق
await db.insert(schema.users).values({ phone: e164(legacy), fullName: "حساب قديم لاختبار الأمان", role: "client", governorate: "بغداد" });
// حسابات عملاء بكلمة مرور معروفة ورقم غير موثّق
const hash = await hashPassword(PW);
for (const [i, p] of unverified.entries())
  await db.insert(schema.users).values({ phone: e164(p), fullName: `عميل غير موثّق ${i + 1} لاختبار الأمان`, role: "client", accountType: "customer", governorate: "بغداد", passwordHash: hash, passwordChangedAt: now, termsAcceptedAt: now });

writeFileSync(out, JSON.stringify({ legacy, unverified }));
console.log(`✓ حسابات الاختبار جاهزة في ${path.resolve(dir)}: قديم 1، غير موثّق ${unverified.length}`);
process.exit(0);
