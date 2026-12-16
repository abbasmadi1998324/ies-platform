// فحص PDF العربي — يعمل أثناء بناء صورة Docker (مرحلة pdfcheck): أي فشل يُفشل البناء نفسه.
// 1) خط عربي في النظام: صفحة بحروف عربية فقط وبلا خطوط مضمّنة (مثل تذييل الصفحات تماماً) يجب أن تُرسم بـ Noto Sans Arabic
//    من النظام — وإلا يظهر تذييل كل ملف PDF مربعات فارغة.
// 2) نموذج اتفاق بالمسار الحقيقي (renderAgreementHtml + generateContractPdf + Chromium): الملف يُنشأ، وفيه خطا
//    Noto Sans Arabic وNoto Kufi Arabic المضمّنان.
// البيانات نموذجية ومعلَّمة بذلك داخل الملف — لا تمثل أي طرف حقيقي، ولا تُلمس أي قاعدة بيانات.
// التشغيل: node node_modules/tsx/dist/cli.mjs --tsconfig tsconfig.json -r ./tests/support/server-only-stub.cjs scripts/pdf-sample.mts <مجلد الناتج>
// على Windows يفشل الشرط 1 (لا Noto Sans Arabic في النظام) — هذا متوقع؛ الفحص المعتمد داخل صورة Linux.
import { mkdirSync, writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import { join } from "node:path";
import { renderAgreementHtml } from "@/lib/agreements/render";
import { browserPath, CHROMIUM_ARGS, generateContractPdf } from "@/lib/contracts/pdf";

const dir = process.argv[2] ?? "pdfcheck";
mkdirSync(dir, { recursive: true });
const out = join(dir, "sample-agreement.pdf");
const fontsOf = (pdf: Uint8Array) =>
  [...new Set([...Buffer.from(pdf).toString("latin1").matchAll(/\/BaseFont\s*\/([A-Za-z0-9+_-]+)/g)].map((m) => m[1].replace(/^[A-Z]{6}\+/, "")))];
const problems: string[] = [];

// 1) خط النظام العربي (كما يراه قالب التذييل)
const executablePath = browserPath();
if (!executablePath) throw new Error("لا متصفح: اضبط CHROMIUM_PATH");
const { default: puppeteer } = await import("puppeteer-core");
const browser = await puppeteer.launch({ executablePath, headless: true, args: CHROMIUM_ARGS });
let systemFonts: string[] = [];
try {
  const page = await browser.newPage();
  await page.setContent(`<html dir="rtl"><body style="font-family:'Noto Sans Arabic';font-size:12pt">اتفاق رقم صفحة من</body></html>`, { waitUntil: "load" });
  systemFonts = fontsOf(await page.pdf({ format: "A4" }));
} finally {
  await browser.close();
}
if (!systemFonts.length || !systemFonts.every((f) => /^NotoSansArabic/i.test(f))) problems.push(`خط النظام للنص العربي ليس Noto Sans Arabic: [${systemFonts.join(", ")}] — ثبّت fonts-noto-core`);

// 2) نموذج الاتفاق
const SAMPLE = "نموذج للتحقق من توليد PDF — بيانات غير حقيقية";
const now = new Date();

const { pdf, pages } = await generateContractPdf(
  ({ fontCss }) =>
    renderAgreementHtml(
      {
        number: "AG-SAMPLE",
        version: 1,
        requestNumber: "REQ-SAMPLE",
        requestTitle: `تصميم معماري لمنزل من طابقين (${SAMPLE})`,
        serviceName: "تصميم البيوت متعددة الطوابق",
        client: { name: "عميل نموذجي" },
        provider: { name: "مكتب هندسي نموذجي", kind: "company" },
        terms: {
          scope: `${SAMPLE}.\nتصميم معماري كامل لطابقين: توزيع الفضاءات، الواجهات الأربع، مقطعان، ومخطط الموقع — مع أرقام لاتينية 2026 وعبارة English mixed داخل النص.`,
          price: 2_500_000,
          durationDays: 21,
          startDate: now.toISOString().slice(0, 10),
          deliveryDate: null,
          deliverables: ["مخططات الطوابق بمقياس 1:100", "الواجهات الأربع", "مقطعان رأسيان", "منظور ثلاثي الأبعاد للواجهة"],
          deliveryFiles: "PDF + DWG",
          revisionsIncluded: 2,
          exclusions: "التصميم الإنشائي والتنفيذ الميداني.",
          paymentTerms: "50% عند الاتفاق و50% عند التسليم.",
          milestones: [
            { title: "التصميم الأولي", percent: 40 },
            { title: "المخططات النهائية", percent: 60 },
          ],
          notes: SAMPLE,
        },
        termsHash: "0".repeat(64),
        clientApprovedAt: now,
        providerApprovedAt: now,
        amends: null,
      },
      { fontCss },
    ),
  "AG-SAMPLE — النسخة 1",
  { footerLabel: "اتفاق رقم" },
);
writeFileSync(out, pdf);

const fonts = fontsOf(pdf);
if (!pages) problems.push("الملف بلا صفحات");
if (!fonts.some((f) => /^NotoSansArabic/i.test(f))) problems.push("خط النص Noto Sans Arabic غير مضمّن");
if (!fonts.some((f) => /^NotoKufiArabic/i.test(f))) problems.push("خط العناوين Noto Kufi Arabic غير مضمّن");

const report = { ok: !problems.length, file: out, bytes: pdf.byteLength, pages, user: userInfo().username, uid: process.getuid?.() ?? null, systemFonts, fonts, problems };
writeFileSync(join(dir, "report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (problems.length) {
  console.error("✗ فحص PDF العربي فشل:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log("✓ فحص PDF العربي نجح");
