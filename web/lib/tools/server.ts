import "server-only";
import { and, desc, eq, gte, isNull } from "drizzle-orm";
import { schema } from "@/lib/db";
import { requestDb } from "@/lib/market/db";
import { getSetting } from "@/lib/market/settings";
import { DEFAULT_CONFIG_VERSION, DEFAULT_TOOL_CONFIG, GOVERNORATES, PRICE_KEYS, type Governorate, type PriceKey, type ResolvedToolConfig, type ToolConfig } from "@/config/tools";
import { sameShape } from "@/lib/tools/shared/config-edit";
import { mergeTiers, tierAllows, tierOf, type Tier, type TierMap } from "@/lib/tools/shared/access";
import { addDays, isoDay } from "@/lib/tools/shared/units";
import { summarizePrice, type PriceReportLike, type SummaryTable } from "@/lib/tools/prices/engine";

/**
 * قراءات قسم الأدوات من قاعدة البيانات (وقت الطلب فقط).
 * قبل تطبيق ترحيل 0015 (جداول الأدوات غير موجودة) تعود القراءات إلى الافتراضي بدل كسر الصفحة،
 * وتُبلغ صفحات الإدارة بذلك عبر tablesReady.
 */

export const SETTING_TIERS = "tools.tiers";
export const SETTING_PRICES_PUBLIC = "tools.prices_public";

/** خطأ «الجدول غير موجود» في Postgres/PGlite */
export function isMissingTable(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string }; message?: string };
  return err?.code === "42P01" || err?.cause?.code === "42P01" || /relation .* does not exist/.test(String(err?.message ?? ""));
}

async function orMissing<T>(fn: () => Promise<T>, fallback: T): Promise<{ value: T; ready: boolean }> {
  try {
    return { value: await fn(), ready: true };
  } catch (e) {
    if (isMissingTable(e)) return { value: fallback, ready: false };
    throw e;
  }
}

/* ───────── الإعدادات ───────── */

/** آخر إصدار من إعدادات الأدوات (أو الافتراضي = الإصدار 0) */
export async function loadToolConfig(): Promise<ResolvedToolConfig & { tablesReady: boolean }> {
  const db = await requestDb();
  const { value, ready } = await orMissing(
    () => db.select().from(schema.toolConfigVersions).orderBy(desc(schema.toolConfigVersions.version)).limit(1),
    [] as (typeof schema.toolConfigVersions.$inferSelect)[],
  );
  const row = value[0];
  if (row && sameShape(DEFAULT_TOOL_CONFIG, row.data)) return { version: row.version, data: row.data as unknown as ToolConfig, tablesReady: ready };
  if (row) console.error("[tools] إصدار الإعدادات", row.version, "بنيته لا تطابق الافتراضي؛ استُعمل الافتراضي");
  return { version: DEFAULT_CONFIG_VERSION, data: DEFAULT_TOOL_CONFIG, tablesReady: ready };
}

export async function listConfigVersions(limit = 20) {
  const db = await requestDb();
  return (
    await orMissing(
      () =>
        db
          .select({ version: schema.toolConfigVersions.version, note: schema.toolConfigVersions.note, createdAt: schema.toolConfigVersions.createdAt, by: schema.users.fullName })
          .from(schema.toolConfigVersions)
          .leftJoin(schema.users, eq(schema.users.id, schema.toolConfigVersions.createdBy))
          .orderBy(desc(schema.toolConfigVersions.version))
          .limit(limit),
      [],
    )
  ).value;
}

/* ───────── سعر الصرف ───────── */

export async function latestFx(): Promise<{ rate: number; effectiveOn: string; source: string } | null> {
  const db = await requestDb();
  const { value } = await orMissing(() => db.select().from(schema.fxRates).orderBy(desc(schema.fxRates.effectiveOn), desc(schema.fxRates.createdAt)).limit(1), []);
  return value[0] ? { rate: value[0].rate, effectiveOn: value[0].effectiveOn, source: value[0].source } : null;
}

export async function listFx(limit = 10) {
  const db = await requestDb();
  return (await orMissing(() => db.select().from(schema.fxRates).orderBy(desc(schema.fxRates.effectiveOn), desc(schema.fxRates.createdAt)).limit(limit), [])).value;
}

/* ───────── مؤشر الأسعار ───────── */

/** نافذة القراءة: ما يكفي للحكم على القِدم + نافذتي السعر والاتجاه */
function lookbackDays(cfg: ToolConfig["price_index"]) {
  return cfg.stale_days + cfg.window_days + cfg.trend_window_days;
}

/** ملخص كل مادة في كل محافظة (المرفوض لا يدخل) */
export async function loadPriceTable(cfg: ToolConfig, today = isoDay(new Date())): Promise<{ table: SummaryTable; fx: number | null; ready: boolean }> {
  const db = await requestDb();
  const since = addDays(today, -lookbackDays(cfg.price_index));
  const { value: rows, ready } = await orMissing(
    () =>
      db
        .select()
        .from(schema.priceReports)
        .where(and(eq(schema.priceReports.status, "active"), gte(schema.priceReports.reportedOn, since))),
    [] as (typeof schema.priceReports.$inferSelect)[],
  );
  const fx = (await latestFx())?.rate ?? null;
  const groups = new Map<string, PriceReportLike[]>();
  for (const r of rows) {
    const k = `${r.governorate}|${r.material}`;
    const list = groups.get(k) ?? [];
    list.push({ amount: r.amount, currency: r.currency, reportedOn: r.reportedOn, source: r.source, status: r.status });
    groups.set(k, list);
  }
  const table: SummaryTable = {};
  for (const g of GOVERNORATES) {
    const row: Partial<Record<PriceKey, ReturnType<typeof summarizePrice>>> = {};
    for (const m of PRICE_KEYS) row[m] = summarizePrice(groups.get(`${g}|${m}`) ?? [], { today, fx, cfg: cfg.price_index });
    table[g] = row;
  }
  return { table, fx, ready };
}

export type PriceReportRow = typeof schema.priceReports.$inferSelect & { createdByName: string | null };

export async function listPriceReports(filter: { material?: PriceKey; governorate?: Governorate; limit?: number }) {
  const db = await requestDb();
  const conds = [filter.material && eq(schema.priceReports.material, filter.material), filter.governorate && eq(schema.priceReports.governorate, filter.governorate)].filter(Boolean);
  const { value } = await orMissing(
    () =>
      db
        .select({ r: schema.priceReports, createdByName: schema.users.fullName })
        .from(schema.priceReports)
        .leftJoin(schema.users, eq(schema.users.id, schema.priceReports.createdBy))
        .where(conds.length ? and(...(conds as never[])) : undefined)
        .orderBy(desc(schema.priceReports.reportedOn), desc(schema.priceReports.createdAt))
        .limit(filter.limit ?? 100),
    [],
  );
  return value.map((x) => ({ ...x.r, createdByName: x.createdByName })) as PriceReportRow[];
}

/* ───────── الباقات والمنح ───────── */

export async function loadTiers(): Promise<TierMap> {
  return mergeTiers(await getSetting<unknown>(SETTING_TIERS, null));
}

export async function pricesPublic(): Promise<boolean> {
  return (await getSetting<boolean>(SETTING_PRICES_PUBLIC, false)) === true;
}

export async function activeGrantsFor(userId: string) {
  const db = await requestDb();
  return (await orMissing(() => db.select().from(schema.toolPaidGrants).where(and(eq(schema.toolPaidGrants.userId, userId), isNull(schema.toolPaidGrants.revokedAt))), [])).value;
}

/** باقة المستخدم الحالي (الزائر = مجاني) */
export async function userTier(user: { id: string; role: string } | null): Promise<Tier> {
  if (!user) return "free";
  if (user.role === "admin") return "paid";
  return tierOf(user, await activeGrantsFor(user.id), new Date());
}

export async function listGrants(limit = 100) {
  const db = await requestDb();
  const granter = schema.users;
  const { value, ready } = await orMissing(
    () =>
      db
        .select({ g: schema.toolPaidGrants, name: schema.users.fullName, phone: schema.users.phone })
        .from(schema.toolPaidGrants)
        .innerJoin(granter, eq(granter.id, schema.toolPaidGrants.userId))
        .orderBy(desc(schema.toolPaidGrants.createdAt))
        .limit(limit),
    [],
  );
  return { grants: value.map((x) => ({ ...x.g, name: x.name, phone: x.phone })), ready };
}

/* ───────── صفحة مؤشر الأسعار ───────── */

/**
 * من يرى صفحة الأسعار: الجميع إذا فعّلها المدير، وإلا المدير فقط (معاينة).
 * التصدير لمن باقته تسمح بـ prices.export.
 */
export async function pricesPageAccess(user: { id: string; role: string } | null) {
  const [open, tiers, tier] = await Promise.all([pricesPublic(), loadTiers(), userTier(user)]);
  const isAdmin = user?.role === "admin";
  return { visible: open || isAdmin, preview: !open && isAdmin, canExport: (open || isAdmin) && tierAllowsExport(tier, tiers) };
}

const tierAllowsExport = (tier: Tier, tiers: TierMap) => tierAllows(tier, tiers["prices.export"]);
