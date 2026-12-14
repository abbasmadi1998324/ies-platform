/** ثوابت تحويل رياضية (ليست معاملات هندسية) وتنسيق الأرقام */

export const PCT = 100;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const ISO_DATE_LEN = 10;

/** تاريخ اليوم بصيغة YYYY-MM-DD (UTC) */
export const isoDay = (d: Date) => d.toISOString().slice(0, ISO_DATE_LEN);

/** عدد الأيام بين تاريخين بصيغة YYYY-MM-DD (b − a) */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / MS_PER_DAY);

export const addDays = (iso: string, days: number) => isoDay(new Date(Date.parse(`${iso}T00:00:00Z`) + days * MS_PER_DAY));

const nf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
/** تنسيق رقم بفواصل الآلاف (أرقام لاتينية كما في بقية المنصة) */
export const fmtNum = (n: number) => nf.format(n);
export const fmtIqd = (n: number) => `${nf.format(Math.round(n))} د.ع`;
