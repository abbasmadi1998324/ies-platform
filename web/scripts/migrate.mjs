// تطبيق ترحيلات قاعدة البيانات على DATABASE_URL (يُشغَّل قبل كل نشر)
import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL غير معرّف. محلياً لا حاجة لهذا الأمر: قاعدة PGlite تُرحَّل تلقائياً.");
  process.exit(1);
}
// التحقق من شهادة الخادم إن وُجدت (كما في lib/db/index.ts)
const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n").trim();
const sql = postgres(url, { max: 1, prepare: false, ...(ca ? { ssl: { ca, rejectUnauthorized: true } } : {}) });
try {
  await migrate(drizzle(sql), { migrationsFolder: path.join(process.cwd(), "drizzle") });
  console.log("✓ تم تطبيق الترحيلات");
} finally {
  await sql.end();
}
