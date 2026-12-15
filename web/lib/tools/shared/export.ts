import "server-only";
import ExcelJS from "exceljs";
import { brand } from "@/lib/brand";
import { browserPath, contractFontCss } from "@/lib/contracts/pdf";
import { letterhead, letterheadCss, printFooterTemplate } from "@/lib/print/brand";

/**
 * تصدير نتائج الأدوات — يعيد استعمال نظام التصدير الحالي:
 * PDF من HTML مستقل بخطَّي Noto Sans/Kufi Arabic المضمّنين عبر puppeteer-core (مثل تقرير الحصر)،
 * وبدون متصفح على الخادم يُعرض المستند للطباعة. Excel عبر exceljs بأوراق من اليمين لليسار.
 * ألوان الهوية من lib/print/brand.ts: كحلي #0B2545 للعناوين، نص #1B2433، رأس الجداول #F4F7FB، حدود #E3E8EF، بيج #A68A64 لخطوط الأقسام.
 */

export const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export type DocTable = { caption?: string; head: string[]; rows: (string | number)[][]; numeric?: number[] };
export type DocSection = { title: string; note?: string; table?: DocTable; html?: string };

const fmt = (v: string | number) => (typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : esc(v));

/** مستند HTML مستقل (RTL، بلا موارد خارجية) بهوية IES */
export async function renderToolDocument(opts: { title: string; subtitle?: string; badge?: string; meta?: [string, string][]; sections: DocSection[]; footerNote?: string }) {
  const fontCss = await contractFontCss();
  const date = new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { dateStyle: "medium", timeZone: "Asia/Baghdad" }).format(new Date());
  const table = (t: DocTable) =>
    `<table>${t.caption ? `<caption>${esc(t.caption)}</caption>` : ""}<thead><tr>${t.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${t.rows
      .map((r) => `<tr>${r.map((c, i) => `<td${t.numeric?.includes(i) ? ' class="num"' : ""}>${fmt(c)}</td>`).join("")}</tr>`)
      .join("")}</tbody></table>`;
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(opts.title)}</title><style>
${fontCss}
${letterheadCss}
@page{size:A4}
*{box-sizing:border-box}
body{font-family:"IES Sans",Tahoma,sans-serif;color:#1B2433;font-size:10.5pt;line-height:1.7;margin:0}
h2{font-family:"IES Kufi","IES Sans",Tahoma,sans-serif;font-weight:700;font-size:13pt;margin:7mm 0 3mm;padding-inline-start:3mm;border-inline-start:3px solid #A68A64;break-after:avoid;color:#0B2545}
.muted{color:#5A6473}
.meta{display:grid;grid-template-columns:repeat(2,1fr);border:1px solid #E3E8EF;margin:0 0 3mm}
.meta div{padding:1.6mm 3mm;border-bottom:1px solid #E3E8EF}.meta dt{color:#5A6473;font-size:9pt}.meta dd{margin:0}
.note{background:#F5EFE6;color:#7A6240;padding:2.5mm 4mm;margin:2mm 0}
table{width:100%;border-collapse:collapse;margin:2mm 0;font-size:9.5pt}
caption{text-align:start;font-weight:700;color:#0B2545;padding:1mm 0}
th{background:#F4F7FB;color:#0B2545;text-align:start;font-weight:700;padding:1.6mm 2mm;border:1px solid #E3E8EF}
td{padding:1.4mm 2mm;border:1px solid #E3E8EF;vertical-align:top}
tr{break-inside:avoid}
.num{font-variant-numeric:tabular-nums;direction:ltr;text-align:right;white-space:nowrap}
.foot{margin-top:8mm;border-top:1px solid #E3E8EF;padding-top:3mm;font-size:9pt;color:#5A6473}
</style></head><body>
${letterhead({ title: opts.title, subtitle: opts.subtitle, rows: [["التاريخ", esc(date)]], badge: opts.badge })}
${opts.meta?.length ? `<dl class="meta">${opts.meta.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : ""}
${opts.sections.map((s) => `<h2>${esc(s.title)}</h2>${s.note ? `<p class="note">${esc(s.note)}</p>` : ""}${s.table ? table(s.table) : ""}${s.html ?? ""}`).join("\n")}
<p class="foot">${esc(brand.fullName)} — ${esc(brand.latinName)}${opts.footerNote ? ` · ${esc(opts.footerNote)}` : ""}</p>
</body></html>`;
}

const noStore = { "Cache-Control": "private, no-store" };

/** يحوّل المستند إلى PDF؛ بدون متصفح على الخادم يعيد HTML للطباعة من المتصفح */
export async function pdfResponse(html: string, filename: string, footerLabel: string): Promise<Response> {
  const executablePath = browserPath();
  if (!executablePath) {
    return new Response(html.replace("</body>", `<script>window.print()</script></body>`), { headers: { "Content-Type": "text/html; charset=utf-8", ...noStore } });
  }
  const { default: puppeteer } = await import("puppeteer-core");
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"] });
  try {
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on("request", (r) => (r.url().startsWith("data:") || r.url() === "about:blank" ? r.continue() : r.abort()));
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate: printFooterTemplate(footerLabel, 14),
      margin: { top: "14mm", bottom: "16mm", left: "14mm", right: "14mm" },
    });
    return new Response(Buffer.from(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}.pdf"`, ...noStore } });
  } finally {
    await browser.close();
  }
}

const GOLD = "FFC6A45C";

/** دفتر Excel بهوية IES: ورقة RTL بعنوان وسطر ملاحظة ورأس جدول ذهبي */
export function toolWorkbook() {
  const wb = new ExcelJS.Workbook();
  wb.creator = brand.fullName;
  wb.created = new Date();
  return wb;
}

export function addTableSheet(wb: ExcelJS.Workbook, name: string, opts: { title: string; note?: string; head: string[]; rows: (string | number | null)[][]; widths?: number[] }) {
  const ws = wb.addWorksheet(name, { views: [{ rightToLeft: true }] });
  const cols = opts.head.length;
  ws.columns = opts.head.map((_, i) => ({ width: opts.widths?.[i] ?? 18 }));
  ws.mergeCells(1, 1, 1, cols);
  ws.getCell(1, 1).value = opts.title;
  ws.getCell(1, 1).font = { bold: true, size: 14 };
  let row = 2;
  if (opts.note) {
    ws.mergeCells(2, 1, 2, cols);
    ws.getCell(2, 1).value = opts.note;
    ws.getCell(2, 1).font = { italic: true, size: 10, color: { argb: "FF6B6B6B" } };
    row = 3;
  }
  row++;
  opts.head.forEach((h, i) => {
    const c = ws.getRow(row).getCell(i + 1);
    c.value = h;
    c.font = { bold: true, color: { argb: "FF222222" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GOLD } };
    c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });
  for (const r of opts.rows) ws.addRow(r);
  return ws;
}

export async function xlsxResponse(wb: ExcelJS.Workbook, filename: string): Promise<Response> {
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${filename}.xlsx"`, ...noStore },
  });
}
