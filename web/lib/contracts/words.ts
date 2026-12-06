/**
 * كتابة المبلغ بالحروف بالصيغة المتداولة في العقود والصكوك العراقية:
 * "فقط مليون وخمسمائة ألف دينار عراقي لا غير".
 */

const ONES = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة", "عشرة", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"];
const TENS = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
const HUNDREDS = ["", "مائة", "مائتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"];

function below1000(n: number, beforeScale = false): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (h) parts.push(beforeScale && h === 2 && r === 0 ? "مائتا" : HUNDREDS[h]);
  if (r) {
    if (r < 20) parts.push(ONES[r]);
    else parts.push(r % 10 ? `${ONES[r % 10]} و${TENS[Math.floor(r / 10)]}` : TENS[Math.floor(r / 10)]);
  }
  return parts.join(" و");
}

const SCALES = [
  { value: 1_000_000_000, one: "مليار", two: "ملياران", plural: "مليارات" },
  { value: 1_000_000, one: "مليون", two: "مليونان", plural: "ملايين" },
  { value: 1_000, one: "ألف", two: "ألفان", plural: "آلاف" },
];

export function numberToArabicWords(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "";
  n = Math.floor(n);
  if (n === 0) return "صفر";
  const parts: string[] = [];
  let rest = n;
  for (const s of SCALES) {
    const c = Math.floor(rest / s.value);
    rest %= s.value;
    if (!c) continue;
    if (c === 1) parts.push(s.one);
    else if (c === 2) parts.push(s.two);
    else if (c <= 10) parts.push(`${below1000(c)} ${s.plural}`);
    else parts.push(`${below1000(c, true)} ${s.one}`);
  }
  if (rest) parts.push(below1000(rest));
  return parts.join(" و");
}

export function amountInWords(n: number): string {
  return `فقط ${numberToArabicWords(n)} دينار عراقي لا غير`;
}
