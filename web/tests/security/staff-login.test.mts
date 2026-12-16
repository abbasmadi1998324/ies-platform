// لا كلمة مرور فريق مشتركة: حسابات الإدارة والفريق بكلمات مرور فردية فقط، والمدير الأول بأمر الخادم
import { spawnSync } from "node:child_process";
import { getDb, schema } from "@/lib/db";
import { eq } from "drizzle-orm";
import { authenticate, NO_STAFF_PASSWORD } from "@/lib/auth/accounts";
import { hashPassword } from "@/lib/auth/password";
let ok = 0, n = 0;
const check = (name: string, c: boolean, x?: unknown) => { n++; if (c) ok++; console.log(c ? "✓" : "✗", name, x ?? ""); };

// متغير قديم مضبوط عمداً: يجب ألا يكون له أي أثر
process.env.STAFF_PASSWORD = "old-shared-team-password-2026";
process.env.ADMIN_PHONES = "07700000501,07700000502";
const db = await getDb();
const byPhone = async (phone: string) => (await db.select().from(schema.users).where(eq(schema.users.phone, phone)))[0];

// 1) مدير أولي بلا حساب: كلمة الفريق القديمة لا تنشئه
const r1 = await authenticate("+9647700000501", process.env.STAFF_PASSWORD, "203.0.113.1");
check("مدير أولي بلا حساب + كلمة الفريق القديمة → مرفوض", !r1.ok, r1);
check("…ولم يُنشأ أي حساب", !(await byPhone("+9647700000501")));

// 2) مهندس فريق قديم بلا كلمة مرور فردية
await db.insert(schema.users).values({ phone: "+9647700000601", role: "engineer", fullName: "مهندس فريق قديم" });
const r2 = await authenticate("+9647700000601", process.env.STAFF_PASSWORD, "203.0.113.1");
check("فريق بلا كلمة فردية + كلمة الفريق القديمة → مرفوض برسالة توجيه للإدارة", !r2.ok && "error" in r2 && r2.error === NO_STAFF_PASSWORD, r2);

// 3) مدير موجود بلا كلمة فردية
await db.insert(schema.users).values({ phone: "+9647700000502", role: "admin" });
const r3 = await authenticate("+9647700000502", process.env.STAFF_PASSWORD, "203.0.113.1");
check("مدير بلا كلمة فردية + كلمة الفريق القديمة → مرفوض", !r3.ok && "error" in r3 && r3.error === NO_STAFF_PASSWORD, r3);

// 4) بعد تعيين كلمة فردية: تدخل بها فقط
await db.update(schema.users).set({ passwordHash: await hashPassword("Own-admin-pass-2026") }).where(eq(schema.users.phone, "+9647700000502"));
const r4 = await authenticate("+9647700000502", "Own-admin-pass-2026", "203.0.113.1");
check("مدير بكلمة مروره الفردية → دخول", r4.ok && r4.user.role === "admin");
const r5 = await authenticate("+9647700000502", process.env.STAFF_PASSWORD, "203.0.113.1");
check("…والكلمة المشتركة القديمة لا تفتح حسابه", !r5.ok);

// 5) أمر الخادم scripts/set-admin-password.mjs على قاعدة مؤقتة منفصلة (لا يمكن فتح قاعدة PGlite نفسها من عمليتين)
const { mkdtempSync } = await import("node:fs");
const { tmpdir } = await import("node:os");
const { join } = await import("node:path");
const dir = join(mkdtempSync(join(tmpdir(), "eng-admin-cli-")), "db");
const { PGlite } = await import("@electric-sql/pglite");
const { drizzle } = await import("drizzle-orm/pglite");
const { migrate } = await import("drizzle-orm/pglite/migrator");
{
  const p = new PGlite(dir);
  await migrate(drizzle(p), { migrationsFolder: "drizzle" });
  await p.query("insert into users (phone, role) values ('+9647700000701', 'client')");
  await p.query("insert into sessions (token_hash, user_id, expires_at) select 'tok-701', id, now() + interval '1 day' from users where phone = '+9647700000701'");
  await p.close();
}
const run = (args: string[], pw: string) =>
  spawnSync(process.execPath, ["scripts/set-admin-password.mjs", ...args], { env: { ...process.env, DATABASE_URL: "", PGLITE_DIR: dir, ADMIN_PASSWORD: pw }, encoding: "utf8" });
const short = run(["07700000801"], "short");
check("الأمر يرفض كلمة مرور أقصر من 12 حرفاً", short.status !== 0 && short.stderr.includes("12"), short.stderr.trim());
const badPhone = run(["12345"], "Long-enough-pass-1");
check("الأمر يرفض رقماً غير عراقي", badPhone.status !== 0);
const created = run(["٠٧٧٠٠٠٠٠٨٠١"], "Cli-admin-pass-2026");
check("الأمر ينشئ حساب مدير جديداً (رقم بأرقام عربية)", created.status === 0 && created.stdout.includes("أُنشئ"), created.stdout.trim() || created.stderr.trim());
check("الأمر لا يطبع الرقم كاملاً", !created.stdout.includes("7700000801"));
const promoted = run(["07700000701", "--must-change"], "Cli-admin-pass-2026");
check("الأمر يرقّي حساباً موجوداً", promoted.status === 0 && promoted.stdout.includes("حُدّث"), promoted.stdout.trim() || promoted.stderr.trim());
{
  const p = new PGlite(dir);
  const users = (await p.query<{ phone: string; role: string; password_hash: string | null; must_change_password: boolean }>("select phone, role, password_hash, must_change_password from users where phone in ('+9647700000801', '+9647700000701') order by phone")).rows;
  const sessions = (await p.query<{ n: number }>("select count(*)::int n from sessions")).rows[0].n;
  const audits = (await p.query<{ n: number }>("select count(*)::int n from audit_logs where action = 'user.admin_password_set_cli'")).rows[0].n;
  await p.close();
  check("الحسابان بدور admin ولكل منهما كلمة مرور scrypt", users.length === 2 && users.every((u) => u.role === "admin" && u.password_hash?.startsWith("scrypt$")), users.map((u) => u.role));
  check("--must-change يُلزم بتغيير الكلمة", users.find((u) => u.phone === "+9647700000701")?.must_change_password === true);
  check("جلسات الحساب المرقّى أُنهيت", sessions === 0, sessions);
  check("العمليتان مسجّلتان في audit_logs", audits === 2, audits);
  // التجزئة التي يكتبها الأمر يتحقق منها التطبيق نفسه
  const { verifyPassword } = await import("@/lib/auth/password");
  check("تجزئة الأمر متوافقة مع verifyPassword في التطبيق", await verifyPassword("Cli-admin-pass-2026", users[0].password_hash));
}

console.log(`\n${ok}/${n} passed`);
process.exit(ok === n ? 0 : 1);
