import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth/session";
import { defaultRates, mergeRates, type Rate, type RateOverride } from "./rates";
import { normalizeInput, type TakeoffInput } from "./input";
import type { TakeoffResult } from "./types";

/** المعدلات الفعالة = القيم الابتدائية + تعديلات الإدارة المحفوظة */
export async function loadRates(): Promise<Rate[]> {
  const db = await getDb();
  const rows = await db.select().from(schema.takeoffRates);
  const overrides: RateOverride[] = rows.map((r) => ({
    key: r.key,
    params: r.params,
    wastePct: r.wastePct,
    source: r.source,
    approved: r.approved,
    version: r.version,
    updatedAt: r.updatedAt.toISOString().slice(0, 10),
  }));
  return mergeRates(overrides, defaultRates);
}

export async function listEstimates(ownerId: string) {
  const db = await getDb();
  return db
    .select({ id: schema.takeoffEstimates.id, number: schema.takeoffEstimates.number, title: schema.takeoffEstimates.title, createdAt: schema.takeoffEstimates.createdAt })
    .from(schema.takeoffEstimates)
    .where(eq(schema.takeoffEstimates.ownerId, ownerId))
    .orderBy(desc(schema.takeoffEstimates.createdAt))
    .limit(100);
}

export type LoadedEstimate = {
  id: string;
  number: string;
  title: string;
  createdAt: Date;
  ownerId: string;
  input: TakeoffInput;
  result: TakeoffResult;
  rates: Rate[];
  ratesFingerprint: string;
  engineVersion: string;
};

/** التقرير لصاحبه ولإدارة المنصة فقط */
export async function getEstimate(user: Pick<CurrentUser, "id" | "role">, id: string): Promise<LoadedEstimate | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const where = user.role === "admin" ? eq(schema.takeoffEstimates.id, id) : and(eq(schema.takeoffEstimates.id, id), eq(schema.takeoffEstimates.ownerId, user.id));
  const [row] = await db.select().from(schema.takeoffEstimates).where(where).limit(1);
  if (!row) return null;
  return {
    id: row.id,
    number: row.number,
    title: row.title,
    createdAt: row.createdAt,
    ownerId: row.ownerId,
    input: normalizeInput(row.input),
    result: row.result as unknown as TakeoffResult,
    rates: row.rates as unknown as Rate[],
    ratesFingerprint: row.ratesFingerprint,
    engineVersion: row.engineVersion,
  };
}
