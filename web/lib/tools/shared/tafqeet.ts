import { pyRound } from "./num";

/**
 * التفقيط بالعربي (صيغة المستندات العراقية) — منقول حرفياً من tafqeet في tools-spec/reference/ies_ref.py.
 * مثال: «فقط سبعة ملايين وثمانمائة وتسعون ألف دينار عراقي لا غير».
 *
 * ملاحظة مسجّلة: دالة العقود (lib/contracts/words.ts) تكتب «مائتان» و«مائتا» قبل الميز، وهذه تكتب «مئتان» كما في المرجع.
 * توحيد الدالتين مؤجل بقرار صاحب المشروع — لا تُستبدل إحداهما بالأخرى دون موافقته.
 */

const ONES = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة", "عشرة",
  "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"];
const TENS = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
const HUND = ["", "مائة", "مئتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"];

const HUNDRED = 100;
const TEEN_LIMIT = 20;
const TEN = 10;
const THOUSAND = 1000;
const MILLION = THOUSAND * THOUSAND;
const BILLION = MILLION * THOUSAND;
const FEW_MAX = 10;
const FEW_MIN = 3;

function below1000(n: number): string {
  const h = Math.floor(n / HUNDRED);
  const rest = n % HUNDRED;
  const parts: string[] = [];
  if (h) parts.push(HUND[h]);
  if (rest) {
    if (rest < TEEN_LIMIT) parts.push(ONES[rest]);
    else {
      const t = Math.floor(rest / TEN);
      const o = rest % TEN;
      parts.push(o ? `${ONES[o]} و${TENS[t]}` : TENS[t]);
    }
  }
  return parts.join(" و");
}

function scale(n: number, one: string, two: string, plural: string, singAfter10: string): string {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= FEW_MIN && n <= FEW_MAX) return `${below1000(n)} ${plural}`;
  return `${below1000(n)} ${singAfter10}`;
}

export const DEFAULT_CURRENCY_WORDS = "دينار عراقي";

export function tafqeet(amount: number, currency = DEFAULT_CURRENCY_WORDS): string {
  let n = pyRound(amount);
  if (n === 0) return `فقط صفر ${currency} لا غير`;
  const b = Math.floor(n / BILLION);
  n %= BILLION;
  const m = Math.floor(n / MILLION);
  n %= MILLION;
  const t = Math.floor(n / THOUSAND);
  const u = n % THOUSAND;
  const groups: string[] = [];
  if (b) groups.push(scale(b, "مليار", "ملياران", "مليارات", "مليار"));
  if (m) groups.push(scale(m, "مليون", "مليونان", "ملايين", "مليون"));
  if (t) groups.push(scale(t, "ألف", "ألفان", "آلاف", "ألف"));
  if (u) groups.push(below1000(u));
  return `فقط ${groups.join(" و")} ${currency} لا غير`;
}
