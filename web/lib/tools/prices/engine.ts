import type { Governorate, PriceIndexConfig, PriceKey, ToolConfig } from "@/config/tools";
import { Q1, Q3, median, quantileInc } from "@/lib/tools/shared/num";
import { PCT, addDays, daysBetween } from "@/lib/tools/shared/units";

/**
 * مؤشر أسعار المواد (الأداة 14) — دوال صافية. كل الأرقام من price_index في الإعدادات.
 * - السعر المعتمد = وسيط آخر window_days (منذ آخر تقرير) بعد إزالة الشاذ خارج [Q1 − k×IQR، Q3 + k×IQR]
 *   والأرباع بالاستيفاء الخطي (QUARTILE.INC).
 * - الحالة: «موثّق» ≥ verified_min_reports تقارير منها ≥ verified_min_suppliers من مورد، «استرشادي» أقل من ذلك،
 *   «قديم» إذا مرّ أكثر من stale_days على آخر تقرير (لا يُستعمل في الكلفة)، «قيد التحديث» إذا لا يوجد تقرير.
 * - الاتجاه: التغير % بين وسيط النافذة الحالية ووسيط trend_window_days التي قبلها.
 * - التقارير بالدولار تُحوّل بسعر الصرف المعتمد؛ بدون سعر صرف تُستبعد ويُذكر ذلك.
 */

export type PriceReportLike = {
  amount: number;
  currency: "IQD" | "USD" | string;
  reportedOn: string;
  source: "supplier" | "platform" | "user" | string;
  status: "active" | "rejected" | string;
};

export type PriceStatus = "verified" | "indicative" | "stale" | "missing";

export const PRICE_STATUS_AR: Record<PriceStatus, string> = {
  verified: "موثّق",
  indicative: "استرشادي",
  stale: "قديم",
  missing: "قيد التحديث",
};

export const PRICE_PENDING_MESSAGE = "أسعار هذه المادة قيد التحديث";

export type PriceSummary = {
  status: PriceStatus;
  /** السعر المعتمد بالدينار (null إذا لا يوجد) */
  value: number | null;
  lastDate: string | null;
  ageDays: number | null;
  reports: number;
  suppliers: number;
  outliers: number;
  trendPct: number | null;
  /** تقارير بالدولار استُبعدت لعدم وجود سعر صرف */
  skippedUsd: number;
};

const toIqd = (r: PriceReportLike, fx: number | null) => (r.currency === "USD" ? (fx ? r.amount * fx : null) : r.amount);

/** يزيل الشاذ بقاعدة IQR ويعيد القيم المقبولة وعدد المستبعد */
export function withoutOutliers(values: number[], k: number): { kept: number[]; outliers: number } {
  const q1 = quantileInc(values, Q1);
  const q3 = quantileInc(values, Q3);
  if (q1 === null || q3 === null) return { kept: [], outliers: 0 };
  const iqr = q3 - q1;
  const lo = q1 - k * iqr;
  const hi = q3 + k * iqr;
  const kept = values.filter((v) => v >= lo && v <= hi);
  return { kept, outliers: values.length - kept.length };
}

export function summarizePrice(reports: PriceReportLike[], opts: { today: string; fx: number | null; cfg: PriceIndexConfig }): PriceSummary {
  const { cfg, today, fx } = opts;
  const usable: { v: number; d: string; supplier: boolean }[] = [];
  let skippedUsd = 0;
  for (const r of reports) {
    if (r.status !== "active") continue;
    const v = toIqd(r, fx);
    if (v === null) {
      skippedUsd++;
      continue;
    }
    usable.push({ v, d: r.reportedOn, supplier: r.source === "supplier" });
  }
  const empty: PriceSummary = { status: "missing", value: null, lastDate: null, ageDays: null, reports: 0, suppliers: 0, outliers: 0, trendPct: null, skippedUsd };
  if (!usable.length) return empty;

  const lastDate = usable.reduce((m, r) => (r.d > m ? r.d : m), usable[0].d);
  const windowStart = addDays(lastDate, -(cfg.window_days - 1));
  const cur = usable.filter((r) => r.d >= windowStart && r.d <= lastDate);
  const { kept, outliers } = withoutOutliers(
    cur.map((r) => r.v),
    cfg.iqr_k,
  );
  const value = median(kept);
  const suppliers = cur.filter((r) => r.supplier).length;
  const ageDays = daysBetween(lastDate, today);

  const prevEnd = addDays(windowStart, -1);
  const prevStart = addDays(windowStart, -cfg.trend_window_days);
  const prev = usable.filter((r) => r.d >= prevStart && r.d <= prevEnd).map((r) => r.v);
  const prevMed = median(withoutOutliers(prev, cfg.iqr_k).kept);
  const trendPct = value !== null && prevMed ? ((value - prevMed) / prevMed) * PCT : null;

  let status: PriceStatus;
  if (ageDays > cfg.stale_days) status = "stale";
  else if (cur.length >= cfg.verified_min_reports && suppliers >= cfg.verified_min_suppliers) status = "verified";
  else status = "indicative";

  return { status, value, lastDate, ageDays, reports: cur.length, suppliers, outliers, trendPct, skippedUsd };
}

/** حالة صالحة لحساب الكلفة */
export const usableForCost = (s: PriceSummary | undefined) => !!s && (s.status === "verified" || s.status === "indicative") && s.value !== null;

export type PriceLookup =
  | { ok: true; key: PriceKey; governorate: Governorate; value: number; date: string; status: PriceStatus; fallbackFrom?: Governorate }
  | { ok: false; key: PriceKey; governorate: Governorate; reason: "missing" | "stale"; message: string };

export type SummaryTable = Partial<Record<Governorate, Partial<Record<PriceKey, PriceSummary>>>>;

/**
 * السعر الذي تستعمله الأدوات. لا يرجع رقماً إذا كان مفقوداً أو قديماً (أكثر من stale_days).
 * الرجوع لسعر محافظة أخرى (fallback_base × معامل المحافظة) لا يحدث إلا إذا فعّلته الإدارة صراحة.
 */
export function priceFor(key: PriceKey, governorate: Governorate, table: SummaryTable, cfg: Pick<ToolConfig, "price_index" | "governorates">): PriceLookup {
  const own = table[governorate]?.[key];
  if (usableForCost(own)) return { ok: true, key, governorate, value: own!.value!, date: own!.lastDate!, status: own!.status };
  const pi = cfg.price_index;
  const base = pi.fallback_base as Governorate;
  if (pi.allow_governorate_fallback && base !== governorate) {
    const b = table[base]?.[key];
    if (usableForCost(b)) {
      const factor = cfg.governorates[governorate].price_factor / cfg.governorates[base].price_factor;
      return { ok: true, key, governorate, value: b!.value! * factor, date: b!.lastDate!, status: b!.status, fallbackFrom: base };
    }
  }
  return { ok: false, key, governorate, reason: own?.status === "stale" ? "stale" : "missing", message: PRICE_PENDING_MESSAGE };
}

/** لكل الأسعار المطلوبة لحساب كلفة: إما كلها متوفرة (مع أقدم تاريخ للشارة) وإما قائمة الناقص */
export function pricesForCost(keys: PriceKey[], governorate: Governorate, table: SummaryTable, cfg: Pick<ToolConfig, "price_index" | "governorates">) {
  const found = keys.map((k) => priceFor(k, governorate, table, cfg));
  const missing = found.filter((f) => !f.ok);
  if (missing.length) return { ok: false as const, missing: missing.map((m) => m.key), message: PRICE_PENDING_MESSAGE };
  const ok = found.filter((f): f is Extract<PriceLookup, { ok: true }> => f.ok);
  const oldest = ok.reduce((m, f) => (f.date < m ? f.date : m), ok[0]?.date ?? "");
  return { ok: true as const, prices: Object.fromEntries(ok.map((f) => [f.key, f])) as Record<PriceKey, Extract<PriceLookup, { ok: true }>>, oldestDate: oldest };
}
