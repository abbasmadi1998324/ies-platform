import "server-only";
import ExcelJS from "exceljs";
import { brand } from "@/lib/brand";
import { browserPath, contractFontCss } from "@/lib/contracts/pdf";

/**
 * تصدير نتائج الأدوات — يعيد استعمال نظام التصدير الحالي:
 * PDF من HTML مستقل بخط IBM Plex Arabic المضمّن عبر puppeteer-core (مثل تقرير الحصر)،
 * وبدون متصفح على الخادم يُعرض المستند للطباعة. Excel عبر exceljs بأوراق من اليمين لليسار.
 * ألوان الهوية IES: حبر #16181B، ذهبي #C6A45C، عاجي #F7F4EE، فحمي #222222.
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
@page{size:A4}
*{box-sizing:border-box}
body{font-family:"Plex Arabic",Tahoma,sans-serif;color:#222222;font-size:9.5pt;line-height:1.7;margin:0}
.head{border-bottom:2px solid #16181B;padding-bottom:4mm;margin-bottom:5mm;display:flex;justify-content:space-between;align-items:flex-end;gap:6mm}
.brand{font-weight:700;color:#16181B;font-size:11pt}.brand span{color:#C6A45C}
h1{font-size:16pt;margin:0 0 1mm;color:#16181B}
h2{font-size:12pt;margin:7mm 0 3mm;padding-inline-start:3mm;border-inline-start:3px solid #C6A45C;break-after:avoid;color:#16181B}
.muted{color:#6b6b6b}
.badge{display:inline-block;border:1px solid #C6A45C;background:#F7F4EE;color:#7F6427;padding:0.6mm 3mm;border-radius:10mm;font-weight:700;font-size:8.5pt}
.meta{display:grid;grid-template-columns:repeat(2,1fr);border:1px solid #e3e3e3;margin:0 0 3mm}
.meta div{padding:1.6mm 3mm;border-bottom:1px solid #eee}.meta dt{color:#6b6b6b;font-size:8pt}.meta dd{margin:0}
.note{border:1px solid #C6A45C;background:#F7F4EE;padding:2.5mm 4mm;margin:2mm 0}
table{width:100%;border-collapse:collapse;margin:2mm 0;font-size:8.5pt}
caption{text-align:start;font-weight:700;padding:1mm 0}
th{background:#F7F4EE;text-align:start;font-weight:700;padding:1.6mm 2mm;border:1px solid #ddd}
td{padding:1.4mm 2mm;border:1px solid #e3e3e3;vertical-align:top}
tr{break-inside:avoid}
.num{font-variant-numeric:tabular-nums;direction:ltr;text-align:right;white-space:nowrap}
.foot{margin-top:8mm;border-top:1px solid #ddd;padding-top:3mm;font-size:8pt;color:#6b6b6b}
</style></head><body>
<div class="head"><div><div class="brand">${esc(brand.short)} <span>·</span> ${esc(brand.name)}</div><h1>${esc(opts.title)}</h1>${opts.subtitle ? `<div class="muted">${esc(opts.subtitle)}</div>` : ""}</div><div style="text-align:left">${
    opts.badge ? `<div class="badge">${esc(opts.badge)}</div>` : ""
  }<div class="muted" style="margin-top:2mm">${esc(date)}</div></div></div>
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
      footerTemplate: `<div style="width:100%;font-size:8pt;color:#555;padding:0 14mm;direction:rtl;display:flex;justify-content:space-between;font-family:Tahoma,Arial,sans-serif"><span>${esc(footerLabel)}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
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
