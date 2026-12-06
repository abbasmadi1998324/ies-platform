import { normalizeDigits } from "@/lib/forms/validate";

/**
 * يحوّل رقم موبايل عراقي إلى صيغة E.164 الدولية (+9647XXXXXXXXX).
 * يقبل: 07XXXXXXXXX · 7XXXXXXXXX · +9647XXXXXXXXX · 009647XXXXXXXXX · مع أرقام عربية أو مسافات.
 * يعيد null إذا لم يكن رقماً عراقياً صالحاً.
 */
export function toE164Iraq(input: string): string | null {
  const digits = normalizeDigits(input).replace(/[\s\-()]/g, "");
  let national: string | null = null;
  if (/^\+9647\d{9}$/.test(digits)) national = digits.slice(4);
  else if (/^009647\d{9}$/.test(digits)) national = digits.slice(5);
  else if (/^9647\d{9}$/.test(digits)) national = digits.slice(3);
  else if (/^07\d{9}$/.test(digits)) national = digits.slice(1);
  else if (/^7\d{9}$/.test(digits)) national = digits;
  return national ? `+964${national}` : null;
}

/** عرض الرقم بالصيغة المحلية: 0780 123 4567 */
export function formatLocal(e164: string | null): string {
  if (!e164) return "—";
  const national = e164.replace(/^\+964/, "0");
  return `${national.slice(0, 4)} ${national.slice(4, 7)} ${national.slice(7)}`;
}
