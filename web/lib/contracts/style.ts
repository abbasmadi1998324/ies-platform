import { letterheadCss } from "@/lib/print/brand";

/** تنسيق مستند العقد (A4) — مشترك بين صيغ العقود والاتفاقات، بهوية الوثائق المطبوعة (lib/print/brand.ts) */
export const contractCss = `${letterheadCss}
@page { size: A4; margin: 18mm 16mm 20mm; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: "IES Sans", Tahoma, Arial, sans-serif; color: #1B2433; font-size: 11pt; line-height: 1.85; direction: rtl; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
@media screen { body { max-width: 210mm; margin: 0 auto; padding: 18mm 16mm; background: #fff; } html { background: #F4F7FB; } }
h1 { font-family: "IES Kufi", "IES Sans", Tahoma, sans-serif; font-size: 19pt; font-weight: 700; color: #0B2545; text-align: center; margin: 0 0 10px; letter-spacing: 0; }
h2 { font-family: "IES Kufi", "IES Sans", Tahoma, sans-serif; font-size: 12.5pt; font-weight: 700; color: #0B2545; margin: 0 0 6px; padding-bottom: 3px; border-bottom: 1.5px solid #A68A64; break-after: avoid; }
h3 { font-size: 11.5pt; font-weight: 700; color: #0B2545; margin: 10px 0 4px; break-after: avoid; }
h3 small { font-weight: 400; color: #5A6473; }
h4 { font-size: 11pt; font-weight: 700; margin: 8px 0 4px; break-after: avoid; }
p { margin: 0 0 6px; text-align: justify; }
.meta { width: 100%; border-collapse: collapse; }
.meta td { width: 50%; padding: 4px 8px; border: 1px solid #E3E8EF; }
.meta span { color: #5A6473; margin-left: 8px; font-size: 10pt; }
.parties { display: flex; gap: 12px; margin-bottom: 12px; }
.party { flex: 1; border: 1px solid #E3E8EF; padding: 4px 10px 8px; }
.party h3 { margin-top: 4px; }
.block, .preamble, .article, .annexes { margin-bottom: 14px; }
table.kv { width: 100%; border-collapse: collapse; }
table.kv th { width: 30%; text-align: right; vertical-align: top; font-weight: 400; color: #5A6473; padding: 3px 6px; border-bottom: 1px solid #E3E8EF; background: #F4F7FB; }
table.kv td { padding: 3px 8px; border-bottom: 1px solid #E3E8EF; vertical-align: top; }
.party table.kv th { width: 38%; }
table.grid { width: 100%; border-collapse: collapse; margin: 6px 0; }
table.grid th, table.grid td { border: 1px solid #E3E8EF; padding: 4px 8px; text-align: right; vertical-align: top; }
table.grid th { background: #F4F7FB; color: #0B2545; font-weight: 700; }
table.grid .n { width: 34px; text-align: center; }
table.grid .amt { width: 34%; }
tr, .work { break-inside: avoid; }
.group { margin-top: 6px; }
.work { margin: 0 0 8px; padding-right: 8px; border-right: 2px solid #E3E8EF; }
.tech { font-weight: 400; color: #5A6473; font-size: 9.5pt; direction: ltr; unicode-bidi: isolate; }
ol.clauses { margin: 0; padding-right: 22px; }
ol.clauses li { margin-bottom: 4px; text-align: justify; }
.signatures { break-inside: avoid; margin: 18px 0 16px; }
.num { display: inline-block; direction: ltr; unicode-bidi: isolate; margin-left: 4px; }
.keep { break-after: avoid; }
.signatures table { width: 100%; border-collapse: collapse; }
.signatures td { width: 50%; vertical-align: top; padding: 10px 12px 16px; border: 1px solid #E3E8EF; }
.sl { font-weight: 700; color: #0B2545; margin-bottom: 8px; }
.sr { margin: 10px 0; min-height: 22px; border-bottom: 1px dotted #8C8579; }
.sr span { color: #5A6473; }
.annexes ol { margin: 0; padding-right: 22px; }
.small { font-size: 9.5pt; color: #5A6473; }
.draft { border: 1.5px dashed #A63A3A; color: #A63A3A; text-align: center; padding: 4px; margin-bottom: 10px; font-weight: 700; font-size: 10pt; }
`;

export const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** نص متعدد الأسطر */
export const para = (s: string | undefined) => esc(s?.trim()).replace(/\n+/g, "<br>");

export function fmtContractDate(iso: string | undefined) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "…/…/……";
  const [y, m, d] = iso.split("-");
  return `${Number(d)}/${Number(m)}/${y}`;
}
