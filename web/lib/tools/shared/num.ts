/**
 * تقريب مطابق لـ Python في المحرك المرجعي (tools-spec/reference/ies_ref.py):
 * - round(x, n) في Python يقرّب القيمة الثنائية الفعلية، والتعادل التام يذهب للزوجي (banker's rounding).
 *   Math.round في JavaScript يقرّب التعادل للأعلى، فتختلف النتائج في حالات قليلة لكنها تغيّر الأعداد الصحيحة
 *   (عدد القوائم، الطابوق...). لذلك تُقرأ القيمة الثنائية بدقة كاملة (toFixed حتى 100 خانة دقيق) ويُطبّق التعادل للزوجي.
 * - ceil_int(x) = ceil(x − 1e-9) لتجنّب رفع عدد صحيح بسبب خطأ الفاصلة العائمة.
 */

const EXTRA_DIGITS = 40;

/** round(x, digits) بسلوك Python */
export function pyRound(x: number, digits = 0): number {
  if (!Number.isFinite(x)) return x;
  const neg = x < 0;
  const s = Math.abs(x).toFixed(digits + EXTRA_DIGITS);
  const dot = s.indexOf(".");
  const keep = s.slice(0, dot + 1 + digits).replace(/\.$/, "");
  const rest = s.slice(dot + 1 + digits);
  let out = Number(keep);
  const unit = Math.pow(10, -digits);
  const first = rest[0];
  const tail = rest.slice(1);
  const tie = first === "5" && /^0*$/.test(tail);
  if (first > "5" || (first === "5" && !tie)) out += unit;
  else if (tie) {
    const lastDigit = Number(keep.replace(".", "").slice(-1));
    if (lastDigit % 2 === 1) out += unit;
  }
  out = Number(out.toFixed(digits));
  return neg ? -out : out;
}

/** r2 في المرجع: round(x, 2) */
export const r2 = (x: number) => pyRound(x + 0, 2);

const CEIL_EPS = 1e-9;
/** ceil_int في المرجع */
export const ceilInt = (x: number) => Math.ceil(x - CEIL_EPS);

/** الوسيط (نفس طريقة المرجع في compare_bids) */
export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
}

/** الربيع بالاستيفاء الخطي (مثل Excel QUARTILE.INC و numpy الافتراضي): p بين 0 و1 */
export function quantileInc(values: number[], p: number): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const h = (s.length - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  return s[lo] + (h - lo) * (s[hi] - s[lo]);
}

/** الربيعان الأول والثالث (لقاعدة IQR) */
export const Q1 = 0.25;
export const Q3 = 0.75;
