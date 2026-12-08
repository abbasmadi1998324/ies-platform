import "server-only";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * توليد ملف PDF للعقد بمتصفح Chromium بدون واجهة (puppeteer-core).
 * - الإنتاج: يجب ضبط CHROMIUM_PATH (مسار Chrome/Chromium على الخادم).
 * - التطوير: يُستخدم Edge أو Chrome المثبت على الجهاز تلقائياً.
 * الخط (IBM Plex Sans Arabic) مضمَّن داخل الملف فلا يحتاج اتصالاً بالإنترنت.
 */

const CANDIDATES = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];

export function browserPath(): string | null {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  if (process.env.NODE_ENV === "production") return null;
  return CANDIDATES.find((p) => existsSync(p)) ?? null;
}

let fontCssCache: Promise<string> | null = null;

/** تعريف الخط مضمّناً (base64) — يُستخدم في المعاينة وفي PDF */
export function contractFontCss(): Promise<string> {
  fontCssCache ??= (async () => {
    const dir = path.join(process.cwd(), "node_modules", "@fontsource", "ibm-plex-sans-arabic", "files");
    const faces: string[] = [];
    for (const weight of [400, 500, 700]) {
      for (const subset of ["arabic", "latin"]) {
        const file = path.join(dir, `ibm-plex-sans-arabic-${subset}-${weight}-normal.woff2`);
        if (!existsSync(file)) continue;
        const b64 = (await readFile(file)).toString("base64");
        const range = subset === "arabic" ? "U+0600-06FF, U+0750-077F, U+0870-08FF, U+FB50-FDFF, U+FE70-FEFF, U+200C-200E, U+2010-2011, U+204F, U+2E41" : "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2212";
        faces.push(`@font-face{font-family:"Plex Arabic";font-weight:${weight};font-style:normal;font-display:block;src:url(data:font/woff2;base64,${b64}) format("woff2");unicode-range:${range};}`);
      }
    }
    return faces.join("\n");
  })().catch((e) => {
    fontCssCache = null;
    throw e;
  });
  return fontCssCache;
}

const pageCount = (pdf: Uint8Array) => (Buffer.from(pdf).toString("latin1").match(/\/Type\s*\/Page(?!s)/g) ?? []).length;

export class PdfUnavailableError extends Error {}

/** يولّد ملف العقد ويعيده مع عدد صفحاته */
export type ContractRenderer = (opts: { number: string; pages: number | null; fontCss: string }) => string;

/** footerLabel: نص تذييل الصفحات (الافتراضي «عقد رقم»؛ الاتفاقات تمرر «اتفاق رقم») */
export async function generateContractPdf(render: ContractRenderer, number: string, opts: { footerLabel?: string } = {}): Promise<{ pdf: Uint8Array; pages: number }> {
  const executablePath = browserPath();
  if (!executablePath) throw new PdfUnavailableError("CHROMIUM_PATH غير مضبوط");
  const { default: puppeteer } = await import("puppeteer-core");
  const fontCss = await contractFontCss();
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"],
  });
  try {
    const page = await browser.newPage();
    // لا يُسمح للمستند بتحميل أي شيء من الشبكة
    await page.setRequestInterception(true);
    page.on("request", (r) => (r.url().startsWith("data:") || r.url() === "about:blank" ? r.continue() : r.abort()));

    const footer = `<div style="width:100%;font-size:8pt;color:#555;padding:0 16mm;direction:rtl;display:flex;justify-content:space-between;font-family:Tahoma,Arial,sans-serif">
<span>${opts.footerLabel ?? "عقد رقم"} ${number}</span><span>صفحة <span class="pageNumber"></span> من <span class="totalPages"></span></span></div>`;

    const renderPdf = async (pages: number | null) => {
      await page.setContent(render({ number, pages, fontCss }), { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      return page.pdf({
        format: "A4",
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: true,
        headerTemplate: "<span></span>",
        footerTemplate: footer,
        margin: { top: "18mm", bottom: "20mm", left: "16mm", right: "16mm" },
      });
    };

    // التوليد الأول لمعرفة عدد الصفحات، ثم التوليد النهائي بذكر العدد في الأحكام الختامية
    const draft = await renderPdf(null);
    let pages = pageCount(draft);
    let pdf = await renderPdf(pages);
    const finalPages = pageCount(pdf);
    if (finalPages !== pages) {
      pages = finalPages;
      pdf = await renderPdf(pages);
    }
    return { pdf, pages: pageCount(pdf) };
  } finally {
    await browser.close();
  }
}
