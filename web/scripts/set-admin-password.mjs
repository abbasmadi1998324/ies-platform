// تعيين كلمة مرور فردية لحساب إدارة (إنشاء المدير الأول، أو الاسترداد عند فقدان الوصول).
// يحل محل كلمة مرور الفريق المشتركة (STAFF_PASSWORD) التي أُزيلت.
//
// الاستخدام (من مجلد web، على الخادم أو من جهاز يصل إلى القاعدة):
//   ADMIN_PASSWORD='<12 حرفاً على الأقل>' node scripts/set-admin-password.mjs 07XXXXXXXXX
// القاعدة: DATABASE_URL (PostgreSQL) — أو PGLITE_DIR للتطوير والاختبار المحلي.
// كلمة المرور تُقرأ من متغير البيئة لا من سطر الأوامر حتى لا تبقى في سجل الأوامر.
// الأثر: ينشئ الحساب بدور admin إن لم يوجد، أو يرقّيه، ويعيّن كلمة المرور، ويُنهي كل جلساته، ويُسجَّل في audit_logs.
// --must-change: يُلزم صاحب الحساب بتغيير كلمة المرور بعد أول دخول.
import { randomBytes, scrypt as scryptCb } from "node:crypto";

const args = process.argv.slice(2);
const mustChange = args.includes("--must-change");
const phoneArg = args.find((a) => !a.startsWith("--"));
const password = process.env.ADMIN_PASSWORD ?? "";

const fail = (msg) => {
  console.error("✗", msg);
  process.exit(1);
};

/** مطابق لـ toE164Iraq في lib/auth/phone.ts */
function toE164Iraq(input) {
  const d = String(input ?? "")
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[\s\-()]/g, "");
  let national = null;
  if (/^\+9647\d{9}$/.test(d)) national = d.slice(4);
  else if (/^009647\d{9}$/.test(d)) national = d.slice(5);
  else if (/^9647\d{9}$/.test(d)) national = d.slice(3);
  else if (/^07\d{9}$/.test(d)) national = d.slice(1);
  else if (/^7\d{9}$/.test(d)) national = d;
  return national ? `+964${national}` : null;
}

/** مطابق لـ hashPassword في lib/auth/password.ts (scrypt$N$r$p$salt$hash) */
function hashPassword(pw) {
  const N = 16384, R = 8, P = 1;
  const salt = randomBytes(16);
  return new Promise((resolve, reject) =>
    scryptCb(pw.normalize("NFKC"), salt, 64, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$")),
    ),
  );
}

const phone = toE164Iraq(phoneArg);
if (!phone) fail("أدخل رقم موبايل عراقي صحيح، مثل: node scripts/set-admin-password.mjs 07801234567");
if (password.length < 12) fail("اضبط ADMIN_PASSWORD بكلمة مرور من 12 حرفاً على الأقل.");

/** واجهة استعلام موحّدة: query(sql, params) → rows */
async function connect() {
  if (process.env.DATABASE_URL) {
    const { default: postgres } = await import("postgres");
    // التحقق من شهادة الخادم إن وُجدت (كما في lib/db/index.ts)
    const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n").trim();
    const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false, ...(ca ? { ssl: { ca, rejectUnauthorized: true } } : {}) });
    return { query: (q, p = []) => sql.unsafe(q, p), close: () => sql.end() };
  }
  if (process.env.PGLITE_DIR) {
    const { PGlite } = await import("@electric-sql/pglite");
    const db = new PGlite(process.env.PGLITE_DIR);
    return { query: async (q, p = []) => (await db.query(q, p)).rows, close: () => db.close() };
  }
  fail("لا قاعدة بيانات: اضبط DATABASE_URL (أو PGLITE_DIR محلياً).");
}

const db = await connect();
try {
  const hash = await hashPassword(password);
  const [existing] = await db.query("select id, role, is_active from users where phone = $1", [phone]);
  let id;
  if (existing) {
    id = existing.id;
    await db.query(
      "update users set role = 'admin', password_hash = $2, must_change_password = $3, password_changed_at = now(), is_active = true where id = $1",
      [id, hash, mustChange],
    );
    await db.query("delete from sessions where user_id = $1", [id]);
  } else {
    const [row] = await db.query(
      "insert into users (phone, role, password_hash, must_change_password, password_changed_at) values ($1, 'admin', $2, $3, now()) returning id",
      [phone, hash, mustChange],
    );
    id = row.id;
  }
  await db.query("insert into audit_logs (actor_id, action, entity_type, entity_id, data) values ($1::uuid, $2, 'user', $3, $4::jsonb)", [
    id,
    "user.admin_password_set_cli",
    String(id),
    JSON.stringify({ created: !existing, previousRole: existing?.role ?? null, mustChange }),
  ]);
  console.log(`✓ ${existing ? "حُدّث" : "أُنشئ"} حساب الإدارة ${phone.replace(/\d{4}$/, "****")}${existing ? " وأُنهيت جلساته السابقة" : ""}.`);
} finally {
  await db.close();
}
