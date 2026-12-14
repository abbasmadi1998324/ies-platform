import type { AgreementTerms } from "@/lib/db/agreement-schema";
import { contractCss, esc, fmtContractDate, para } from "@/lib/contracts/style";
import { amountInWords } from "@/lib/contracts/words";

/** مستند الاتفاق النهائي (نسخة اعتمدها الطرفان) — يُولَّد PDF منه بنفس محرك العقود */

export type AgreementDoc = {
  number: string;
  version: number;
  requestNumber: string;
  requestTitle: string;
  serviceName: string;
  client: { name: string };
  provider: { name: string; kind: string };
  terms: AgreementTerms;
  termsHash: string;
  clientApprovedAt: Date;
  providerApprovedAt: Date;
  /** ما تغيّر عن النسخة السارية السابقة (إن وُجدت) */
  amends: { version: number; changed: string[] } | null;
};

const money = (n: number) => n.toLocaleString("en-US");
const baghdad = new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Baghdad" });

const EXTRA_CSS = `
.hash { direction: ltr; unicode-bidi: isolate; font-family: Consolas, monospace; font-size: 8.5pt; color: #444; word-break: break-all; }
.approvals td { width: 50%; vertical-align: top; padding: 8px 12px; border: 1px solid #CFC9BD; }
.approvals { width: 100%; border-collapse: collapse; }
`;

export function renderAgreementHtml(d: AgreementDoc, opts: { fontCss?: string } = {}): string {
  const t = d.terms;
  const rows: [string, string][] = [
    ["رقم الطلب", d.requestNumber],
    ["الخدمة", d.serviceName],
    ["عنوان الطلب", d.requestTitle],
  ];
  const termRows: [string, string][] = [
    ["السعر الإجمالي", `<b>${esc(money(t.price))}</b> دينار عراقي (${esc(amountInWords(t.price))})`],
    ["مدة التنفيذ", `${t.durationDays} يوماً`],
    ["تاريخ البدء المتوقع", t.startDate ? fmtContractDate(t.startDate) : "يُحدد عند بدء التنفيذ"],
    ["تاريخ التسليم المتوقع", t.deliveryDate ? fmtContractDate(t.deliveryDate) : "وفق مدة التنفيذ"],
    ["التعديلات المشمولة", `${t.revisionsIncluded}`],
  ];
  if (t.deliveryFiles.trim()) termRows.push(["ملفات التسليم", esc(t.deliveryFiles)]);

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<title>اتفاق تقديم خدمة هندسية — ${esc(d.number)}</title>
<style>${opts.fontCss ?? ""}${contractCss}${EXTRA_CSS}</style></head>
<body>
<header class="head">
  <h1>اتفاق تقديم خدمة هندسية</h1>
  <table class="meta"><tr>
    <td><span>رقم الاتفاق</span><b class="num">${esc(d.number)}</b></td>
    <td><span>النسخة</span><b>${d.version}</b>${d.amends ? ` <span>(تعديل على النسخة ${d.amends.version})</span>` : ""}</td>
  </tr></table>
</header>
<section class="parties">
  <div class="party"><h3>الطرف الأول <small>(العميل)</small></h3><p>${esc(d.client.name)}</p></div>
  <div class="party"><h3>الطرف الثاني <small>(${esc(d.provider.kind)})</small></h3><p>${esc(d.provider.name)}</p></div>
</section>
<section class="block">
  <h2>الطلب</h2>
  <table class="kv">${rows.map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join("")}</table>
</section>
<section class="article"><h2>1. نطاق العمل</h2><p>${para(t.scope)}</p></section>
<section class="article"><h2>2. المخرجات</h2><ol class="clauses">${t.deliverables.map((x) => `<li>${esc(x)}</li>`).join("")}</ol></section>
<section class="article"><h2>3. السعر والمدة</h2><table class="kv">${termRows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("")}</table></section>
${
  t.milestones.length
    ? `<section class="article"><h2>4. مراحل التنفيذ</h2><table class="grid"><thead><tr><th class="n">ت</th><th>المرحلة</th><th>النسبة</th><th class="amt">المبلغ (دينار عراقي)</th></tr></thead><tbody>${t.milestones
        .map((m, i) => `<tr><td class="n">${i + 1}</td><td>${esc(m.title)}</td><td>${m.percent}%</td><td class="amt">${esc(money(Math.round((t.price * m.percent) / 100)))}</td></tr>`)
        .join("")}</tbody></table></section>`
    : ""
}
${t.paymentTerms.trim() ? `<section class="article"><h2>شروط الدفع</h2><p>${para(t.paymentTerms)}</p></section>` : ""}
${t.exclusions.trim() ? `<section class="article"><h2>ما لا يشمله الاتفاق</h2><p>${para(t.exclusions)}</p></section>` : ""}
${t.notes.trim() ? `<section class="article"><h2>ملاحظات</h2><p>${para(t.notes)}</p></section>` : ""}
${d.amends?.changed.length ? `<section class="article"><h2>ما عدّلته هذه النسخة</h2><p>${esc(d.amends.changed.join("، "))}. تحل هذه النسخة محل النسخة ${d.amends.version} من تاريخ اعتمادها.</p></section>` : ""}
<section class="signatures">
  <h2>موافقة الطرفين</h2>
  <p class="small">سُجلت موافقة كل طرف إلكترونياً على المنصة على نص هذه النسخة تحديداً، بالبصمة المبينة أدناه. أي تغيير في النص يغيّر البصمة.</p>
  <table class="approvals"><tr>
    <td><div class="sl">الطرف الأول — ${esc(d.client.name)}</div>وافق في: ${esc(baghdad.format(d.clientApprovedAt))}</td>
    <td><div class="sl">الطرف الثاني — ${esc(d.provider.name)}</div>وافق في: ${esc(baghdad.format(d.providerApprovedAt))}</td>
  </tr></table>
  <p class="small">بصمة النص (SHA-256):</p>
  <p class="hash">${esc(d.termsHash)}</p>
</section>
</body></html>`;
}
