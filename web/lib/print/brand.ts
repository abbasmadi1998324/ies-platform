import { brand } from "@/lib/brand";

/**
 * هوية الوثائق المطبوعة (العقود والاتفاقات وتقرير الحصر ونشرة الأسعار ومستندات الأدوات).
 * مصدر واحد للترويسة والألوان والخطوط والتذييل؛ دوال نقية بلا قراءة ملفات.
 * الخطوط تُضمَّن من lib/contracts/pdf.ts (contractFontCss): Noto Sans Arabic للنص وNoto Kufi Arabic للعناوين.
 */

export const printColors = {
  navy: "#0B2545",
  text: "#1B2433",
  muted: "#5A6473",
  line: "#E3E8EF",
  headBg: "#F4F7FB",
  beige: "#A68A64",
  beigeText: "#7A6240",
  beigeSoft: "#F5EFE6",
} as const;

/** عائلات الخط المضمّنة في الوثائق (أسماء داخلية تطابق @font-face في contractFontCss) */
export const printFonts = {
  body: `"IES Sans", Tahoma, Arial, sans-serif`,
  head: `"IES Kufi", "IES Sans", Tahoma, Arial, sans-serif`,
} as const;

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** رمز الشعار بالكحلي (نفس رسم public/brand/logo/IES_mark_navy.svg) */
export function printMark(heightMm = 11): string {
  const n = printColors.navy;
  const rects = [
    "M54 54 L108 54 L108 354 L54 354Z",
    "M147 54 L201 54 L201 354 L147 354Z",
    "M147 54 L309 54 L309 108 L147 108Z",
    "M147 300 L309 300 L309 354 L147 354Z",
    "M348 54 L510 54 L510 108 L348 108Z",
    "M348 54 L402 54 L402 231 L348 231Z",
    "M456 177 L510 177 L510 354 L456 354Z",
    "M348 300 L510 300 L510 354 L348 354Z",
  ];
  return `<svg class="lh-mark" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 564 408" style="height:${heightMm}mm;width:auto" role="img" aria-label="${esc(brand.short)}">${rects
    .map((d) => `<path fill="${n}" d="${d}"/>`)
    .join("")}<path fill="${printColors.beige}" d="M147 177 L510 177 L510 231 L147 231Z"/></svg>`;
}

/** تنسيق الترويسة المشتركة — يُضاف إلى CSS كل وثيقة */
export const letterheadCss = `
.lh{position:relative;display:flex;justify-content:space-between;align-items:center;gap:6mm;padding-bottom:3.5mm;margin-bottom:6mm;border-bottom:2px solid ${printColors.navy};break-inside:avoid}
.lh::after{content:"";position:absolute;bottom:-2.5px;inset-inline-start:0;width:64px;height:3px;background:${printColors.beige}}
.lh-brand{display:flex;align-items:center;gap:3.5mm;flex-shrink:0}
.lh-sep{width:1.5px;align-self:stretch;background:${printColors.beige};margin:1mm 0}
.lh-names{line-height:1.35}
.lh-ar{font-family:${printFonts.head};font-weight:700;color:${printColors.navy};font-size:12pt}
.lh-en{color:${printColors.muted};font-size:9pt;letter-spacing:.03em;direction:ltr;text-align:right}
.lh-doc{flex:1;min-width:0;text-align:left;line-height:1.45}
.lh-doc h1{font-family:${printFonts.head};font-weight:700;color:${printColors.navy};font-size:14pt;line-height:1.35;margin:0 0 1mm;text-align:left}
.lh-sub{color:${printColors.muted};font-size:10pt;margin:0 0 .6mm}
.lh-row{font-size:9.5pt;color:${printColors.text};margin:0}
.lh-row span{color:${printColors.muted};margin-inline-end:2mm}
.lh-row b{font-weight:700}
.lh-badge{display:inline-block;margin-top:1mm;background:${printColors.beigeSoft};color:${printColors.beigeText};padding:.4mm 3mm;border-radius:1.5mm;font-weight:700;font-size:9pt}
`;

/**
 * الترويسة: الرمز + فاصل بيج + الاسمان على جانب، وعنوان الوثيقة ورقمها وتاريخها على الجانب الآخر،
 * ثم خط كحلي 2px يبدأ بقطعة بيج 64×3.
 * rows: قيمها HTML جاهز (يُهرَّب ما يأتي من المستخدم قبل التمرير)؛ العنوان والتسميات تُهرَّب هنا.
 */
export function letterhead(opts: { title: string; subtitle?: string; rows?: [string, string][]; badge?: string }): string {
  return `<header class="lh">
<div class="lh-brand">${printMark()}<span class="lh-sep"></span><div class="lh-names"><div class="lh-ar">${esc(brand.name)}</div><div class="lh-en">${esc(brand.latin)}</div></div></div>
<div class="lh-doc"><h1>${esc(opts.title)}</h1>${opts.subtitle ? `<p class="lh-sub">${esc(opts.subtitle)}</p>` : ""}${(opts.rows ?? [])
    .map(([k, v]) => `<p class="lh-row"><span>${esc(k)}</span>${v}</p>`)
    .join("")}${opts.badge ? `<span class="lh-badge">${esc(opts.badge)}</span>` : ""}</div>
</header>`;
}

/**
 * تذييل الصفحات الموحّد (قالب Chromium): اسم الوثيقة ورقمها، ثم «صفحة س من ص».
 * قالب التذييل لا يرى خطوط الصفحة المضمّنة، فيُستعمل خط النظام: Noto Sans Arabic على الخادم (Linux، حزمة fonts-noto-core
 * في صورة Docker)، وTahoma على Windows حيث لا يوجد Noto. بلا خط عربي في النظام يظهر التذييل مربعات فارغة.
 */
export function printFooterTemplate(label: string, sidePaddingMm = 16): string {
  return `<div style="width:100%;font-size:9pt;color:${printColors.muted};padding:0 ${sidePaddingMm}mm;direction:rtl;display:flex;justify-content:space-between;font-family:'Noto Sans Arabic',Tahoma,Arial,sans-serif"><span>${esc(
    label,
  )}</span><span>صفحة <span class="pageNumber"></span> من <span class="totalPages"></span></span></div>`;
}

/* ── Excel ── */

/** ألوان دفاتر Excel (ARGB): العنوان كحلي، رأس الجداول #F4F7FB بنص كحلي وحدود #E3E8EF */
export const xlsxColors = {
  title: "FF0B2545",
  muted: "FF5A6473",
  headFill: "FFF4F7FB",
  headFont: "FF0B2545",
  border: "FFE3E8EF",
} as const;

type XlsxCell = import("exceljs").Cell;
const thin = { style: "thin" as const, color: { argb: xlsxColors.border } };

/** خلية رأس جدول بهوية الوثائق؛ fill اختياري للرؤوس الملوّنة دلالياً (مثل جداول المدخلات) */
export function styleXlsxHeader(c: XlsxCell, fill: string = xlsxColors.headFill) {
  c.font = { bold: true, color: { argb: xlsxColors.headFont } };
  c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
  c.border = { top: thin, bottom: thin, left: thin, right: thin };
  c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
}

/** عنوان الورقة (الصف الأول) وسطر الملاحظة تحته */
export function styleXlsxTitle(c: XlsxCell) {
  c.font = { bold: true, size: 14, color: { argb: xlsxColors.title } };
}
export function styleXlsxNote(c: XlsxCell) {
  c.font = { italic: true, size: 10, color: { argb: xlsxColors.muted } };
}
