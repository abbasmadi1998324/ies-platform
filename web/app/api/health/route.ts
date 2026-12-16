import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "@/lib/db";

/**
 * فحص الصحة.
 * - GET /api/health: العملية حيّة فقط (لا يلمس القاعدة) — يستعمله فحص المنصة، فانقطاع قصير في القاعدة لا يعيد تشغيل الحاوية.
 * - GET /api/health?deep=1: يتحقق من القاعدة أيضاً (select 1 بمهلة ثانيتين).
 * الرد {"ok":true} أو {"ok":false} فقط — بلا رسائل خطأ ولا إصدارات ولا أي تفاصيل داخلية.
 */
const HEADERS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
const DB_TIMEOUT_MS = 2000;

async function dbAlive(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<false>((resolve) => (timer = setTimeout(() => resolve(false), DB_TIMEOUT_MS)));
    const check = getDb()
      .then((db) => db.execute(sql`select 1`))
      .then(() => true as const)
      // بعد انتهاء المهلة قد يفشل الاتصال متأخراً — لا رفض غير معالَج
      .catch(() => false as const);
    return await Promise.race([check, timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request: Request) {
  await connection();
  if (new URL(request.url).searchParams.get("deep") !== "1") return Response.json({ ok: true }, { headers: HEADERS });
  const ok = await dbAlive();
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: HEADERS });
}
