import type { QConfig } from "@/config/quantities";
import { srcOrder, type Cell, type Line, type Src, type Unit, type V } from "./model";

/** أدوات مشتركة لدوال المحرك: تركيب المصدر، التقريب، بناء سطر الكمية. لا أرقام هندسية هنا. */

export type S = { src: Src; conf: number | null };

/** المصدر الأضعف بين المدخلات، وأدنى ثقة بين القيم المستخرجة */
export function weakest(...xs: (V<unknown> | S | null | undefined)[]): S {
  let src: Src = "user";
  let conf: number | null = null;
  for (const x of xs) {
    if (!x) continue;
    if (srcOrder.indexOf(x.src) > srcOrder.indexOf(src)) src = x.src;
    const c = x.conf ?? null;
    if (c !== null) conf = conf === null ? c : Math.min(conf, c);
  }
  return { src, conf };
}

export const val = <T>(v: T, src: Src = "user", conf: number | null = null): V<T> => ({ v, src, conf });

/** الوحدات التي تُعد بالقطعة: تُقرّب إلى الأعلى */
export const COUNT_UNITS: Unit[] = ["قطعة", "كيس"];

export function roundTo(v: number, decimals: number) {
  const k = 10 ** decimals;
  // toPrecision يزيل خطأ الفاصلة العائمة (8.195 تُخزن 8.19499…) فيُقرَّب النصف إلى الأعلى كما في الحساب اليدوي
  return Math.round(Number((v * k).toPrecision(12))) / k;
}

export function roundQty(v: number, unit: Unit, decimals: number) {
  // يُطرح جزء صغير جداً قبل التقريب للأعلى حتى لا تتحول 12.0000000001 إلى 13 بسبب حساب الفاصلة العائمة
  return COUNT_UNITS.includes(unit) ? Math.ceil(roundTo(v, decimals + 4)) : roundTo(v, decimals);
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** تنسيق رقم داخل نص المعادلة */
export const fmtN = (v: number, decimals: number) => {
  const r = roundTo(v, decimals);
  return Number.isInteger(r) ? String(r) : r.toFixed(decimals).replace(/0+$/, "").replace(/\.$/, "");
};

export type LineSpec = {
  key: string;
  title: string;
  unit: Unit;
  net: number;
  wastePct?: number;
  from: S;
  formula: string;
  refs?: string[];
  note?: string;
  estimate?: boolean;
};

/** سطر كمية: الكمية النهائية = الصافية × (1 + الهدر) */
export function line(cfg: QConfig, s: LineSpec): Line {
  const d = cfg.general.decimals.value;
  const w = s.wastePct ?? 0;
  return {
    key: s.key,
    title: s.title,
    unit: s.unit,
    net: roundTo(s.net, d),
    wastePct: w,
    qty: roundQty(s.net * (1 + w / 100), s.unit, d),
    src: s.from.src,
    conf: s.from.conf,
    formula: s.formula,
    refs: s.refs ?? [],
    note: s.note,
    estimate: s.estimate,
  };
}

/** خلية جدول رقمية مقرّبة، مع مصدرها إن وُجد */
export const numCell = (v: number, decimals: number, from?: S): Cell => (from ? { v: roundTo(v, decimals), src: from.src, conf: from.conf } : roundTo(v, decimals));

/** تحويل وحدات (ليس معاملاً هندسياً) */
export const KG_PER_TON = 1000;

/** نسبة مئوية كمعامل: 5% ⇐ 1.05 */
export const withWaste = (pct: number) => 1 + pct / 100;

/** تحويل نسبة مئوية من الإعدادات إلى كسر (تحويل وحدات لا معامل هندسي) */
export const PCT = 100;
export const frac = (pct: number) => pct / PCT;
/** تحويل وحدات الطول */
export const MM_PER_M = 1000;
export const CM_PER_M = 100;
