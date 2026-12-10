// تجهيز حسابات اختبار توحيد المسارات (tests/e2e/navigation.e2e.mjs) داخل قاعدة اختبار معزولة فقط.
// يرفض قاعدة التطوير (web/.data/pglite) وأي قاعدة خارجية. الخادم يجب أن يكون متوقفاً (PGlite لعملية واحدة).
// الاستخدام (من مجلد web):
//   PGLITE_DIR=<نسخة-معزولة> npx tsx --tsconfig tsconfig.json -r ./tests/support/server-only-stub.cjs tests/support/seed-nav-fixtures.mts <ملف-الناتج.json>
// ينشئ: عميلاً بلا طلبات سابقة، وعميلاً بلا اسم، وعميلاً له طلب سابق (مسودة في المسار القديم)، ومهندساً مستقلاً برقم غير موثّق،
// وعضواً في فريق شركة، ومدعواً بدعوة معلّقة، ومديراً، ومهندس فريق المنصة — مع كلمات مرور معروفة وجلسات دخول.
import path from "node:path";
import { writeFileSync } from "node:fs";
import { createHash, randomBytes, randomInt } from "node:crypto";

const dir = process.env.PGLITE_DIR;
const devDir = path.resolve(process.cwd(), ".data", "pglite");
if (!dir) throw new Error("اضبط PGLITE_DIR على نسخة اختبار معزولة.");
if (path.resolve(dir) === devDir) throw new Error("مرفوض: هذه قاعدة التطوير. استخدم نسخة معزولة.");
if (process.env.DATABASE_URL) throw new Error("مرفوض: DATABASE_URL مضبوط. هذا السكربت لقاعدة PGlite معزولة فقط.");
const out = process.argv[2];
if (!out) throw new Error("حدّد ملف الناتج.");

const { getDb, schema } = await import("@/lib/db");
const { hashPassword } = await import("@/lib/auth/password");
const { sql } = await import("drizzle-orm");
const db = await getDb();
const PW = process.env.E2E_USER_PASSWORD ?? "Test-pass-2026";
const hash = await hashPassword(PW);
const now = new Date();
const tag = randomBytes(2).toString("hex");

type Acc = { phone: string; id: string; session: string };
const A: Record<string, Acc> = {};
async function account(key: string, v: { name: string | null; role?: "client" | "admin" | "engineer"; accountType?: "customer" | "engineer" | "company" | null; verified?: boolean }) {
  const local = "078" + String(randomInt(10_000_000, 99_999_999));
  const [u] = await db
    .insert(schema.users)
    .values({
      phone: "+964" + local.slice(1),
      fullName: v.name ? `${v.name} ${tag}` : null,
      role: v.role ?? "client",
      accountType: v.accountType === undefined ? "customer" : v.accountType,
      governorate: "بغداد",
      passwordHash: hash,
      passwordChangedAt: now,
      termsAcceptedAt: now,
      phoneVerifiedAt: v.verified === false ? null : now,
    })
    .returning({ id: schema.users.id });
  const token = randomBytes(32).toString("base64url");
  await db.insert(schema.sessions).values({ tokenHash: createHash("sha256").update(token).digest("hex"), userId: u.id, expiresAt: new Date(Date.now() + 86400000) });
  A[key] = { phone: local, id: u.id, session: token };
  return u.id;
}

await account("CUST", { name: "عميل بلا طلبات سابقة" });
await account("NONAME", { name: null });
await account("LEGACY", { name: "عميل له طلب سابق" });
await account("ENG", { name: "مهندس قيد التفعيل", accountType: "engineer", verified: false });
await account("OWNER", { name: "مالك شركة", accountType: "company" });
await account("MEMBER", { name: "عضو فريق" });
await account("INVITEE", { name: "مدعو" });
await account("ADMIN", { name: "مدير المنصة", role: "admin", accountType: null });
await account("STAFF", { name: "مهندس فريق المنصة", role: "engineer", accountType: null });
await db.insert(schema.engineerProfiles).values({ userId: A.ENG.id, slug: `eng-nav-${tag}`, displayName: `مهندس ${tag}` });

// طلب سابق (مسودة في المسار القديم) لصاحبه
const [legacyDraft] = await db
  .insert(schema.serviceRequests)
  .values({ serviceCode: "quantities", clientId: A.LEGACY.id, formVersion: 1, formData: {}, title: `مسودة حصر سابقة ${tag}` })
  .returning({ id: schema.serviceRequests.id });

// شركة بمالكها، وعضو انضم بدعوة مقبولة، ودعوة معلّقة لمستخدم آخر
const [co] = await db.insert(schema.companyProfiles).values({ ownerId: A.OWNER.id, slug: `co-nav-${tag}`, name: `شركة التنقل ${tag}`, kind: "company", governorate: "بغداد" }).returning({ id: schema.companyProfiles.id });
await db.insert(schema.companyMembers).values({ companyId: co.id, userId: A.OWNER.id, role: "owner" });
const week = new Date(Date.now() + 7 * 86400000);
const [mi] = await db.insert(schema.companyInvitations).values({ companyId: co.id, inviteeId: A.MEMBER.id, role: "project_manager", invitedBy: A.OWNER.id, expiresAt: week }).returning({ id: schema.companyInvitations.id });
await db.transaction(async (tx) => {
  await tx.execute(sql`select set_config('ies.company_member_change', ${A.OWNER.id}, true)`);
  await tx.update(schema.companyInvitations).set({ status: "accepted", respondedAt: now }).where(sql`id = ${mi.id}`);
  await tx.insert(schema.companyMembers).values({ companyId: co.id, userId: A.MEMBER.id, role: "project_manager" });
});
await db.insert(schema.companyInvitations).values({ companyId: co.id, inviteeId: A.INVITEE.id, role: "engineer", invitedBy: A.OWNER.id, expiresAt: week });

writeFileSync(out, JSON.stringify({ accounts: A, password: PW, legacyDraft: legacyDraft.id, companyId: co.id }, null, 2));
console.log(`✓ حسابات اختبار المسارات جاهزة في ${path.resolve(dir)}: ${Object.keys(A).length} حساب`);
process.exit(0);
