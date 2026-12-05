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

type Holder = { db?: Promise<Database> };
const globalHolder = globalThis as unknown as { __engDb?: Holder };
const holder: Holder = (globalHolder.__engDb ??= {});

const MIGRATIONS = path.join(process.cwd(), "drizzle");

async function connect(): Promise<Database> {
  const url = process.env.DATABASE_URL;

  if (url) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const client = postgres(url, { max: Number(process.env.DATABASE_POOL_MAX ?? 5), prepare: false });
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
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db as unknown as Database;
}

export function getDb(): Promise<Database> {
  holder.db ??= connect().catch((error) => {
    holder.db = undefined;
    throw error;
  });
  return holder.db;
}

export { schema };
