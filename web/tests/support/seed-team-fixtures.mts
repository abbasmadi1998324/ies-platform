// تجهيز حسابات اختبار فريق الشركة ودعواتها (tests/e2e/company-team.e2e.mjs) داخل قاعدة اختبار معزولة فقط.
// يرفض قاعدة التطوير (web/.data/pglite) وأي قاعدة خارجية. الخادم يجب أن يكون متوقفاً (PGlite لعملية واحدة).
// الاستخدام (من مجلد web):
//   PGLITE_DIR=<نسخة-معزولة> npx tsx --tsconfig tsconfig.json -r ./tests/support/server-only-stub.cjs tests/support/seed-team-fixtures.mts <ملف-الناتج.json>
// ينشئ: شركتين بمالكيهما، وأعضاء مرشحين، ومهندساً مستقلاً، ودعوة منتهية، ودعوة لشخص انضم لاحقاً إلى شركة أخرى، وجلسات دخول لكل الحسابات.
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
const hash = await hashPassword(process.env.E2E_USER_PASSWORD ?? "Test-pass-2026");
const now = new Date();
const tag = randomBytes(2).toString("hex");

const accounts: Record<string, { phone: string; id: string; session: string; name: string }> = {};
async function account(key: string, name: string, accountType: "customer" | "company" | "engineer") {
  const local = "078" + String(randomInt(10_000_000, 99_999_999));
  const [u] = await db
    .insert(schema.users)
    .values({ phone: "+964" + local.slice(1), fullName: `${name} ${tag}`, role: "client", accountType, governorate: "بغداد", passwordHash: hash, passwordChangedAt: now, termsAcceptedAt: now, phoneVerifiedAt: now })
    .returning({ id: schema.users.id });
  const token = randomBytes(32).toString("base64url");
  await db.insert(schema.sessions).values({ tokenHash: createHash("sha256").update(token).digest("hex"), userId: u.id, expiresAt: new Date(Date.now() + 86400000) });
  accounts[key] = { phone: local, id: u.id, session: token, name: `${name} ${tag}` };
  return u.id;
}

async function company(ownerKey: string, name: string) {
  const ownerId = accounts[ownerKey].id;
  const [co] = await db.insert(schema.companyProfiles).values({ ownerId, slug: `co-team-${tag}-${ownerKey.toLowerCase()}`, name: `${name} ${tag}`, kind: "company", governorate: "بغداد" }).returning({ id: schema.companyProfiles.id });
  await db.insert(schema.companyMembers).values({ companyId: co.id, userId: ownerId, role: "owner" });
  return co.id;
}
const week = () => new Date(Date.now() + 7 * 86400000);

await account("OWN_A", "مالك شركة أ", "company");
await account("OWN_B", "مالك شركة ب", "company");
for (const [k, n] of [["MGR", "مدير أول"], ["MGR2", "مدير ثان"], ["PM", "مدير مشروع"], ["NEWBIE", "مدعو جديد"], ["LATE", "مدعو متأخر"], ["BMEM", "عضو شركة ب"], ["OUTSIDER", "غريب"]] as const) await account(k, n, "customer");
await account("ENG", "مهندس مستقل", "engineer");
await db.insert(schema.engineerProfiles).values({ userId: accounts.ENG.id, slug: `eng-team-${tag}`, displayName: accounts.ENG.name });

const coA = await company("OWN_A", "شركة فريق أ");
const coB = await company("OWN_B", "شركة فريق ب");

// دعوة منتهية من الشركة أ
const [late] = await db
  .insert(schema.companyInvitations)
  .values({ companyId: coA, inviteeId: accounts.LATE.id, role: "engineer", invitedBy: accounts.OWN_A.id, expiresAt: new Date(Date.now() - 60_000) })
  .returning({ id: schema.companyInvitations.id });
// دعوة من الشركة أ لشخص انضم بعدها إلى الشركة ب (عبر المسار الصحيح: دعوة مقبولة بإذن الإجراء)
const [toBmem] = await db
  .insert(schema.companyInvitations)
  .values({ companyId: coA, inviteeId: accounts.BMEM.id, role: "requests_officer", invitedBy: accounts.OWN_A.id, expiresAt: week() })
  .returning({ id: schema.companyInvitations.id });
const [bInv] = await db.insert(schema.companyInvitations).values({ companyId: coB, inviteeId: accounts.BMEM.id, role: "engineer", invitedBy: accounts.OWN_B.id, expiresAt: week() }).returning({ id: schema.companyInvitations.id });
await db.transaction(async (tx) => {
  await tx.execute(sql`select set_config('ies.company_member_change', ${accounts.OWN_B.id}, true)`);
  await tx.update(schema.companyInvitations).set({ status: "accepted", respondedAt: now }).where(sql`id = ${bInv.id}`);
  await tx.insert(schema.companyMembers).values({ companyId: coB, userId: accounts.BMEM.id, role: "engineer" });
});

writeFileSync(out, JSON.stringify({ accounts, coA, coB, lateInvitation: late.id, bmemInvitation: toBmem.id }, null, 2));
console.log(`✓ حسابات اختبار الفريق جاهزة في ${path.resolve(dir)}: ${Object.keys(accounts).length} حساب، شركتان`);
process.exit(0);
