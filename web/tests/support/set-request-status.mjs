// أداة اختبار محلية فقط: تضبط حالة طلب سوق في قاعدة PGlite للتطوير (web/.data/pglite) والخادم متوقف.
// لا تعمل على قاعدة PostgreSQL خارجية. الاستخدام: node tests/support/set-request-status.mjs <reqId> <status>
import { PGlite } from "@electric-sql/pglite";
const [id, status] = process.argv.slice(2);
if (process.env.DATABASE_URL) throw new Error("هذه الأداة لقاعدة التطوير المحلية فقط.");
if (!/^[0-9a-f-]{36}$/i.test(id ?? "") || !status) throw new Error("الاستخدام: <reqId> <status>");
const db = new PGlite(process.env.PGLITE_DIR ?? ".data/pglite");
const r = await db.query(`update market_requests set status = $2, updated_at = now() where id = $1 returning id, status`, [id, status]);
console.log(r.rows);
await db.close();
