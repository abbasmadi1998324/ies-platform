import "server-only";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { printFooterTemplate } from "@/lib/print/brand";

/**
 * توليد ملف PDF للعقد بمتصفح Chromium بدون واجهة (puppeteer-core).
 * - الإنتاج: يجب ضبط CHROMIUM_PATH (مسار Chrome/Chromium على الخادم).
 * - التطوير: يُستخدم Edge أو Chrome المثبت على الجهاز تلقائياً.
 * الخطوط (Noto Sans Arabic للنص وNoto Kufi Arabic للعناوين) مضمَّنة داخل الملف فلا تحتاج اتصالاً بالإنترنت.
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

/**
 * وسائط تشغيل Chromium لكل ملفات PDF.
 * --disable-dev-shm-usage: الذاكرة المشتركة (/dev/shm) صغيرة في الحاويات وبيئات البناء (64MB)، فيتعطل المتصفح بدونها.
 */
export const CHROMIUM_ARGS = ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--font-render-hinting=none"];

let fontCssCache: Promise<string> | null = null;

/**
 * الخطوط المضمّنة (base64) — تُستخدم في المعاينة وفي PDF. تُضمَّن الأوزان المستعملة فقط:
 * «IES Sans» = Noto Sans Arabic بوزنَي 400 و700، و«IES Kufi» = Noto Kufi Arabic بوزن 700 للعناوين،
 * كلٌّ بمجموعتَي الحروف العربية واللاتينية. المتصفح يضمّن في PDF الحروف المستعملة فقط.
 */
const FONT_FACES = [
  { family: "IES Sans", pkg: "noto-sans-arabic", weights: [400, 700] },
  { family: "IES Kufi", pkg: "noto-kufi-arabic", weights: [700] },
] as const;

const RANGES = {
  arabic: "U+0600-06FF, U+0750-077F, U+0870-088E, U+0890-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC",
  latin: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
} as const;

export function contractFontCss(): Promise<string> {
  fontCssCache ??= (async () => {
    const faces: string[] = [];
    for (const f of FONT_FACES) {
      const dir = path.join(process.cwd(), "node_modules", "@fontsource", f.pkg, "files");
      for (const weight of f.weights) {
        for (const subset of ["arabic", "latin"] as const) {
          const file = path.join(dir, `${f.pkg}-${subset}-${weight}-normal.woff2`);
          if (!existsSync(file)) continue;
          const b64 = (await readFile(file)).toString("base64");
          faces.push(`@font-face{font-family:"${f.family}";font-weight:${weight};font-style:normal;font-display:block;src:url(data:font/woff2;base64,${b64}) format("woff2");unicode-range:${RANGES[subset]};}`);
        }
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
    args: CHROMIUM_ARGS,
  });
  try {
    const page = await browser.newPage();
    // لا يُسمح للمستند بتحميل أي شيء من الشبكة
    await page.setRequestInterception(true);
    page.on("request", (r) => (r.url().startsWith("data:") || r.url() === "about:blank" ? r.continue() : r.abort()));

    const footer = printFooterTemplate(`${opts.footerLabel ?? "عقد رقم"} ${number}`);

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
