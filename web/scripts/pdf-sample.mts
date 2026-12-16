// نموذج PDF عربي للتحقق من صورة الإنتاج (Docker): يولّد اتفاقاً بالمسار الحقيقي نفسه
// (renderAgreementHtml + generateContractPdf + Chromium + الخطوط المضمّنة) ثم يفحص الخطوط داخل الملف.
// البيانات نموذجية للتحقق فقط ومعلَّمة بذلك داخل الملف — لا تمثل أي طرف حقيقي، ولا يُكتب شيء في القاعدة.
// التشغيل (داخل الحاوية): node node_modules/tsx/dist/cli.mjs --tsconfig tsconfig.json -r ./tests/support/server-only-stub.cjs scripts/pdf-sample.mts /out/sample.pdf
import { writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import { renderAgreementHtml } from "@/lib/agreements/render";
import { generateContractPdf } from "@/lib/contracts/pdf";

const out = process.argv[2] ?? "sample-agreement.pdf";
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

// الخطوط المضمّنة في الملف: Noto Sans/Kufi Arabic (المضمّنة، وخط النظام للتذييل) وخط أحادي المسافة لبصمة SHA-256 فقط.
// أي خط آخر يعني أن نصاً عربياً وقع على خط بديل (مثل Tahoma على Windows، أو مربعات فارغة على Linux بلا خط عربي).
const text = Buffer.from(pdf).toString("latin1");
const fonts = [...new Set([...text.matchAll(/\/BaseFont\s*\/([A-Za-z0-9+_-]+)/g)].map((m) => m[1].replace(/^[A-Z]{6}\+/, "")))];
const MONO = /^(Consolas|LiberationMono|DejaVuSansMono|NotoSansMono)/i;
const foreign = fonts.filter((f) => !/^Noto(Sans|Kufi)Arabic/i.test(f) && !MONO.test(f));
console.log(JSON.stringify({ file: out, bytes: pdf.byteLength, pages, user: userInfo().username, uid: process.getuid?.(), fonts, foreign }, null, 2));
if (!pages || !fonts.length || foreign.length) {
  console.error("✗ الخطوط غير متوقعة أو الملف فارغ");
  process.exit(1);
}
console.log("✓ PDF عربي بخطوط Noto المضمّنة فقط");
