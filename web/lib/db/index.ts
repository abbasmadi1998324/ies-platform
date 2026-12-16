import "server-only";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

/**
 * اتصال قاعدة البيانات.
 * - إذا وُجد DATABASE_URL: اتصال PostgreSQL حقيقي (الإنتاج: Supabase / Neon / أي خادم).
 * - غير ذلك (التطوير فقط): PGlite — PostgreSQL كامل يعمل محلياً ويحفظ في web/.data/pglite.
 */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

type Holder = { db?: Promise<Database>; journal?: number; migrating?: Promise<void> };
const globalHolder = globalThis as unknown as { __engDb?: Holder };
const holder: Holder = (globalHolder.__engDb ??= {});

const MIGRATIONS = path.join(process.cwd(), "drizzle");

/**
 * التحقق من شهادة خادم القاعدة: DATABASE_CA_CERT (نص الشهادة PEM، مثل ${db.CA_CERT} في DigitalOcean).
 * sslmode=require في الرابط يشفّر فقط ولا يتحقق من هوية الخادم؛ مع الشهادة يُرفض أي خادم لا توقّعه.
 * (المنطق نفسه منسوخ في scripts/migrate.mjs وscripts/set-admin-password.mjs)
 */
function databaseTls(): { ssl?: { ca: string; rejectUnauthorized: true } } {
  const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n").trim();
  return ca ? { ssl: { ca, rejectUnauthorized: true } } : {};
}

async function connect(): Promise<Database> {
  const url = process.env.DATABASE_URL;

  if (url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const client = postgres(url, { max: Number(process.env.DATABASE_POOL_MAX ?? 5), prepare: false, ...databaseTls() });
    const db = drizzle(client, { schema });
    if (process.env.DATABASE_AUTO_MIGRATE === "true") {
      const { migrate } = await import("drizzle-orm/postgres-js/migrator");
      await migrate(db, { migrationsFolder: MIGRATIONS });
    }
    return db as unknown as Database;
  }

  if (process.env.NODE_ENV === "production" && process.env.ALLOW_LOCAL_DB !== "true") {
    throw new Error("DATABASE_URL غير مضبوط. قاعدة البيانات المحلية غير مسموحة في الإنتاج.");
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dataDir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  // PGlite لا ينشئ المجلدات الأب، فننشئها مسبقاً
  const { mkdir } = await import("node:fs/promises");
  await mkdir(path.dirname(dataDir), { recursive: true });
  const client = new PGlite(dataDir);
  const db = drizzle(client, { schema });
  holder.journal = await journalStamp();
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db as unknown as Database;
}

/** بصمة ملف سجل الترحيلات — لاكتشاف ترحيل جديد أثناء التطوير */
async function journalStamp() {
  const { stat } = await import("node:fs/promises");
  return (await stat(path.join(MIGRATIONS, "meta", "_journal.json"))).mtimeMs;
}

/** التطوير المحلي فقط: تطبيق أي ترحيل جديد دون إعادة تشغيل الخادم */
async function migrateIfChanged(db: Database) {
  const stamp = await journalStamp();
  if (stamp === holder.journal) return;
  holder.migrating ??= (async () => {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migrate(db as any, { migrationsFolder: MIGRATIONS });
    holder.journal = stamp;
  })().finally(() => (holder.migrating = undefined));
  await holder.migrating;
}

export async function getDb(): Promise<Database> {
  holder.db ??= connect().catch((error) => {
    holder.db = undefined;
    throw error;
  });
  const db = await holder.db;
  if (!process.env.DATABASE_URL && process.env.NODE_ENV !== "production") await migrateIfChanged(db);
  return db;
}

export { schema };
