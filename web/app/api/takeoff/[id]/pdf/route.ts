import { getCurrentUser } from "@/lib/auth/session";
import { getEstimate } from "@/lib/takeoff/server";
import { renderEstimateHtml } from "@/lib/takeoff/report-html";
import { browserPath, CHROMIUM_ARGS, contractFontCss } from "@/lib/contracts/pdf";
import { audit } from "@/lib/audit";
import { printFooterTemplate } from "@/lib/print/brand";

/** تقرير الحصر التقديري بصيغة PDF — لصاحبه وللإدارة. يُولّد عند الطلب من اللقطة المحفوظة. */
export async function GET(request: Request, ctx: RouteContext<"/api/takeoff/[id]/pdf">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  // أدوات المنصة للأعضاء فقط (حساب برقم هاتف)
  if (!user?.phone) return new Response("يجب تسجيل الدخول", { status: 401 });
  const e = await getEstimate(user, id);
  if (!e) return new Response("غير موجود", { status: 404 });

  const html = renderEstimateHtml(e, await contractFontCss());
  const executablePath = browserPath();
  // بدون متصفح على الخادم: يُعرض المستند للطباعة من المتصفح (حفظ كـ PDF)
  if (!executablePath) {
    return new Response(html.replace("</body>", `<script>window.print()</script></body>`), {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  }

  const { default: puppeteer } = await import("puppeteer-core");
  const browser = await puppeteer.launch({ executablePath, headless: true, args: CHROMIUM_ARGS });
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
      footerTemplate: printFooterTemplate(`تقرير حصر كميات رقم ${e.number}`, 14),
      margin: { top: "14mm", bottom: "16mm", left: "14mm", right: "14mm" },
    });
    await audit(user.id, "takeoff.pdf_downloaded", "takeoff_estimate", e.id);
    void request;
    return new Response(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${e.number}.pdf"`,
        "Cache-Control": "private, no-store",
      },
    });
  } finally {
    await browser.close();
  }
}
