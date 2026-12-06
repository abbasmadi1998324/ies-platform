import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/session";

/** عقود المستخدم — العقد خاص بمن أنشأه فقط */
export async function listContracts(userId: string) {
  const db = await getDb();
  return db
    .select({
      id: schema.contracts.id,
      number: schema.contracts.number,
      type: schema.contracts.type,
      status: schema.contracts.status,
      title: schema.contracts.title,
      updatedAt: schema.contracts.updatedAt,
      issuedAt: schema.contracts.issuedAt,
    })
    .from(schema.contracts)
    .where(eq(schema.contracts.ownerId, userId))
    .orderBy(desc(schema.contracts.updatedAt));
}

export async function getOwnedContract(user: Pick<CurrentUser, "id">, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const [row] = await db
    .select()
    .from(schema.contracts)
    .where(and(eq(schema.contracts.id, id), eq(schema.contracts.ownerId, user.id)))
    .limit(1);
  return row ?? null;
}

export async function contractVersions(contractId: string) {
  const db = await getDb();
  return db
    .select({
      id: schema.contractVersions.id,
      version: schema.contractVersions.version,
      pages: schema.contractVersions.pages,
      sizeBytes: schema.contractVersions.sizeBytes,
      sha256: schema.contractVersions.sha256,
      createdAt: schema.contractVersions.createdAt,
      storageKey: schema.contractVersions.storageKey,
    })
    .from(schema.contractVersions)
    .where(eq(schema.contractVersions.contractId, contractId))
    .orderBy(desc(schema.contractVersions.version));
}
