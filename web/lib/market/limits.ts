import "server-only";
import { and, count, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { ActionError } from "@/lib/requests/core";

/**
 * حدود يومية لإنشاء الطلبات وإرسالها (حماية من الإغراق وإساءة الاستخدام).
 * نافذة متحركة 24 ساعة لكل حساب. القيم قابلة للضبط من البيئة، وتُطبق في التطوير والإنتاج.
 *   REQUEST_DRAFTS_PER_DAY   مسودات جديدة (طلبات السوق + طلبات فريق المنصة)   — افتراضي 20
 *   REQUEST_SUBMITS_PER_DAY  طلبات مُرسلة/منشورة في السوق                       — افتراضي 5
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : d;
};
export const draftsPerDay = () => num(process.env.REQUEST_DRAFTS_PER_DAY, 20);
export const submitsPerDay = () => num(process.env.REQUEST_SUBMITS_PER_DAY, 5);

async function counted(table: typeof schema.marketRequests | typeof schema.serviceRequests, userId: string, col: "createdAt" | "submittedAt") {
  const db = await getDb();
  const since = new Date(Date.now() - DAY_MS);
  const [r] = await db
    .select({ n: count() })
    .from(table)
    .where(and(eq(table.clientId, userId), gt(table[col], since)));
  return Number(r?.n ?? 0);
}

/** قبل إنشاء مسودة جديدة (أي نوع طلب) */
export async function assertDraftQuota(userId: string) {
  const n = (await counted(schema.marketRequests, userId, "createdAt")) + (await counted(schema.serviceRequests, userId, "createdAt"));
  if (n >= draftsPerDay()) throw new ActionError(`وصلت إلى الحد اليومي لإنشاء الطلبات (الحد: ${draftsPerDay()} خلال 24 ساعة). أكمل مسوداتك الحالية أو حاول لاحقاً.`);
}

/** قبل إرسال/نشر طلب في السوق */
export async function assertSubmitQuota(userId: string) {
  const n = await counted(schema.marketRequests, userId, "submittedAt");
  if (n >= submitsPerDay()) throw new ActionError(`وصلت إلى الحد اليومي لنشر الطلبات (الحد: ${submitsPerDay()} خلال 24 ساعة). مسودتك محفوظة ويمكنك إرسالها لاحقاً.`);
}
