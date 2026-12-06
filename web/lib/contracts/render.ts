import { clauseDefs, fmtMoney } from "./clauses";
import { includedWorks, type IncludedWork } from "./validate";
import { startLabels, supplierLabels, toNumber, typeInfo, type ContractData } from "./types";
import { amountInWords } from "./words";

/**
 * يولّد مستند العقد (HTML كامل) بالصيغة الرسمية العراقية.
 * المستند نفسه يُستخدم للمعاينة في المتصفح ولتوليد ملف PDF، فيتطابق ما يراه المستخدم مع الملف.
 * لا تظهر في العقد إلا الأعمال المختارة بـ"نعم" والبنود غير المعلّمة "لا ينطبق".
 */

export type RenderOptions = {
  number?: string | null;
  /** عدد صفحات العقد (يُحسب بعد التوليد الأول) */
  pages?: number | null;
  fontCss?: string;
  draft?: boolean;
};

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** نص متعدد الأسطر */
const para = (s: string | undefined) => esc(s?.trim()).replace(/\n+/g, "<br>");

export function fmtContractDate(iso: string | undefined) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "…/…/……";
  const [y, m, d] = iso.split("-");
  return `${Number(d)}/${Number(m)}/${y}`;
}

const scopeSentence: Record<string, string> = {
  structure: "أعمال الهيكل",
  finishes: "أعمال التشطيبات",
  turnkey: "أعمال البناء كاملةً وتسليمه جاهزاً للاستخدام (تسليم مفتاح)",
};

export function annexList(d: ContractData): string[] {
  const list = d.annexes.map((a) => a.trim()).filter(Boolean);
  if (d.money.method === "measured" && !list.some((a) => a.includes("الكميات"))) list.unshift("جدول الكميات وأسعار الوحدة المتفق عليها");
  return list;
}

export function renderContractHtml(d: ContractData, opts: RenderOptions = {}): string {
  const info = typeInfo(d.type);
  const works = includedWorks(d);
  const first = d.parties.first;
  const second = d.parties.second;
  const annexes = annexList(d);
  const articles: { title: string; body: string }[] = [];

  /* التمهيد والملاحق */
  articles.push({
    title: "التمهيد والملاحق",
    body: `<p>يُعدّ التمهيد أعلاه${annexes.length ? " والملاحق المذكورة في نهاية هذا العقد" : ""} جزءاً لا يتجزأ من هذا العقد ويُقرأ معه.</p>`,
  });

  /* موضوع العقد */
  articles.push({
    title: "موضوع العقد",
    body: `<p>يتعهد الطرف الثاني بتنفيذ ${scopeSentence[d.type ?? "structure"]} في العقار المبين في التمهيد، وفق ما هو مبين في المادة (3) من هذا العقد${annexes.length ? " وملاحقه" : ""}.</p>
<p>كل عمل غير مذكور في المادة (3) لا يُعدّ مشمولاً بهذا العقد ما لم يتفق عليه الطرفان تحريرياً.</p>`,
  });

  /* نطاق الأعمال */
  articles.push({ title: "نطاق الأعمال ومواصفاتها", body: renderScope(works, d) });

  /* مبلغ العقد */
  const total = toNumber(d.money.total);
  const moneyBody =
    d.money.method === "lump"
      ? `<p>مبلغ هذا العقد الإجمالي (<b>${esc(fmtMoney(d.money.total))}</b>) دينار عراقي${total ? ` (${esc(amountInWords(total))})` : ""}، وهو مبلغ مقطوع يشمل جميع الأعمال المبينة في المادة (3)، بما فيها المواد التي يجهزها الطرف الثاني وأجور العمل، ولا يجوز المطالبة بزيادته إلا عن أعمال إضافية متفق عليها تحريرياً.</p>`
      : `<p>تُحتسب مستحقات الطرف الثاني على أساس الكميات المنفذة فعلاً، والمُذرّعة بمحضر مشترك موقّع من الطرفين، مضروبةً بأسعار الوحدة المتفق عليها في جدول الكميات والأسعار الملحق بهذا العقد.</p>${
          total ? `<p>يُقدّر مبلغ العقد تخمينياً بـ(<b>${esc(fmtMoney(d.money.total))}</b>) دينار عراقي (${esc(amountInWords(total))})، والعبرة بالكميات المنفذة فعلاً.</p>` : ""
        }`;
  articles.push({ title: "مبلغ العقد", body: moneyBody });

  /* طريقة الدفع */
  articles.push({
    title: "طريقة الدفع",
    body: `<p>يدفع الطرف الأول إلى الطرف الثاني مبلغ العقد على الدفعات الآتية، مقابل وصل استلام موقّع من الطرف الثاني:</p>
<table class="grid"><thead><tr><th class="n">ت</th><th>موعد الاستحقاق</th><th class="amt">المبلغ (دينار عراقي)</th></tr></thead><tbody>
${d.money.payments.map((p, i) => `<tr><td class="n">${i + 1}</td><td>${para(p.when)}</td><td class="amt">${esc(fmtMoney(p.amount))}</td></tr>`).join("\n")}
</tbody></table>`,
  });

  /* مدة التنفيذ */
  const start =
    d.duration.start === "date" ? `من تاريخ ${fmtContractDate(d.duration.startDate)}` : (startLabels[d.duration.start ?? ""] ?? "…");
  articles.push({
    title: "مدة التنفيذ",
    body: `<p>يلتزم الطرف الثاني بإنجاز الأعمال موضوع هذا العقد وتسليمها خلال مدة (<b>${esc(d.duration.days)}</b>) يوماً تبدأ ${esc(start)}، ولا تُمدد هذه المدة إلا باتفاق تحريري بين الطرفين.</p>`,
  });

  /* الشروط المتفق عليها */
  for (const c of clauseDefs) {
    const entry = d.clauses[c.key];
    if (!c.always && entry?.has !== true) continue;
    const lines = c.text(entry?.fields ?? {}, d).map((t) => esc(t));
    articles.push({ title: c.title, body: numbered(lines) });
  }
  for (const c of d.customClauses) {
    if (!c.title?.trim() && !c.text?.trim()) continue;
    articles.push({ title: c.title?.trim() ?? "", body: `<p>${para(c.text)}</p>` });
  }

  /* الأحكام الختامية */
  const placeOfSigning = d.project.governorate ? `في ${esc(d.project.governorate)} ` : "";
  const articleCount = articles.length + 1;
  articles.push({
    title: "أحكام ختامية",
    body: numbered([
      "تسري أحكام القانون المدني العراقي رقم (40) لسنة 1951 فيما لم يرد به نص في هذا العقد.",
      "لا يُعتد بأي تعديل أو إضافة على هذا العقد ما لم يكن تحريرياً وموقعاً من الطرفين.",
      `حُرّر هذا العقد ${placeOfSigning}بتاريخ ${fmtContractDate(d.contractDate)}، ويتكون من (${articleCount}) مادة${opts.pages ? ` و(${opts.pages}) صفحة` : ""}، من نسختين أصليتين بيد كل طرف نسخة للعمل بموجبها.`,
    ]),
  });

  const title = info?.title ?? "عقد مقاولة";
  const projectRows: [string, string | undefined][] = [
    ["المحافظة", d.project.governorate],
    ["الموقع", d.project.address],
    ["رقم القطعة والمقاطعة", d.project.plot],
    ["نوع البناء", d.project.buildingType],
    ["عدد الطوابق", d.project.floors],
    ["مساحة القطعة أو البناء", d.project.area ? `${d.project.area} م²` : undefined],
    ["اسم المشروع", d.project.name],
  ];

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<title>${esc(title)}${opts.number ? ` — ${esc(opts.number)}` : ""}</title>
<style>${opts.fontCss ?? ""}${CSS}</style></head>
<body>
${opts.draft ? `<div class="draft">مسودة للمراجعة بين الطرفين — غير صالحة للتوقيع قبل إصدارها</div>` : ""}
<header class="head">
  <h1>${esc(title)}</h1>
  <table class="meta"><tr>
    <td><span>رقم العقد</span><b>${esc(opts.number ?? "يُحدد عند الإصدار")}</b></td>
    <td><span>تاريخ التحرير</span><b>${fmtContractDate(d.contractDate)}</b></td>
  </tr></table>
</header>

<section class="parties">
  ${partyBlock("الطرف الأول", "صاحب العمل", first, false)}
  ${partyBlock("الطرف الثاني", "المقاول", second, true)}
</section>

<section class="block">
  <h2>بيانات العقار موضوع العقد</h2>
  <table class="kv">${projectRows
    .filter(([, v]) => v && String(v).trim())
    .map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`)
    .join("")}</table>
</section>

<section class="preamble">
  <h2>التمهيد</h2>
  <p>لما كان الطرف الأول يرغب في تنفيذ ${scopeSentence[d.type ?? "structure"]} في العقار المبين أعلاه${
    d.project.plot ? ` المرقم (${esc(d.project.plot)})` : ""
  }، وحيث أبدى الطرف الثاني استعداده لتنفيذها وفق الشروط والمواصفات الواردة في هذا العقد، فقد اتفق الطرفان وهما بكامل أهليتهما المعتبرة شرعاً وقانوناً على ما يأتي:</p>
</section>

${articles.map((a, i) => `<section class="article"><h2>المادة (${i + 1}) — ${esc(a.title)}</h2>${a.body}</section>`).join("\n")}

<section class="signatures">
  <h2>التواقيع</h2>
  <table><tr>
    ${signCell("الطرف الأول (صاحب العمل)", first.name)}
    ${signCell("الطرف الثاني (المقاول)", second.name)}
  </tr>${
    d.options.witnesses
      ? `<tr>${signCell("الشاهد الأول", "")}${signCell("الشاهد الثاني", "")}</tr>`
      : ""
  }</table>
</section>

${
  annexes.length
    ? `<section class="annexes"><h2>ملاحق العقد</h2><ol>${annexes.map((a) => `<li>${esc(a)}</li>`).join("")}</ol>
<p class="small">يوقّع الطرفان على كل صفحة من صفحات الملاحق.</p></section>`
    : ""
}
</body></html>`;
}

function numbered(lines: string[]) {
  if (lines.length === 1) return `<p>${lines[0]}</p>`;
  return `<ol class="clauses">${lines.map((l) => `<li>${l}</li>`).join("")}</ol>`;
}

function partyBlock(label: string, role: string, p: ContractData["parties"]["first"], contractor: boolean) {
  const rows: [string, string | undefined][] = [
    ["الاسم", p.name],
    ["رقم البطاقة الوطنية", p.idNumber],
    ...(contractor ? ([["هوية المقاول أو إجازة المقاولة", p.license]] as [string, string | undefined][]) : []),
    ["العنوان", p.address],
    ["رقم الهاتف", p.phone],
    ["يمثله", p.representative],
  ];
  return `<div class="party"><h3>${label} <small>(${role})</small></h3><table class="kv">${rows
    .filter(([, v]) => v && v.trim())
    .map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`)
    .join("")}</table></div>`;
}

function signCell(label: string, name: string | undefined) {
  return `<td><div class="sl">${label}</div><div class="sr"><span>الاسم:</span> ${esc(name ?? "")}</div><div class="sr"><span>التوقيع:</span></div><div class="sr"><span>التاريخ:</span></div></td>`;
}

function renderScope(works: IncludedWork[], d: ContractData): string {
  const groups: { label: string; items: IncludedWork[] }[] = [];
  for (const w of works) {
    const last = groups[groups.length - 1];
    if (last && last.label === w.group.label) last.items.push(w);
    else groups.push({ label: w.group.label, items: [w] });
  }
  const intro = `<p class="keep">يشمل هذا العقد الأعمال الآتية حصراً، وبالتفاصيل التي اتفق عليها الطرفان لكل عمل:</p>`;
  return (
    intro +
    groups
      .map((g, gi) => {
        const items = g.items
          .map((w, wi) => {
            const name = `${w.parentLabel ? `${esc(w.parentLabel)}: ` : ""}${esc(w.label)}${
              d.options.showTechnical && w.technical ? ` <span class="tech">(${esc(w.technical)})</span>` : ""
            }`;
            const rows = w.points
              .map((p) => {
                const v = w.values[p.key];
                if (!v || v.na) return "";
                let text = v.value?.trim() ?? "";
                if (!text) return "";
                if (p.kind === "quantity") text = `${text} ${v.unit ?? ""}`;
                else if (p.kind === "supplier") text = supplierLabels[text] ?? text;
                return `<tr><th>${esc(p.label)}</th><td>${p.kind === "text" ? para(text) : esc(text)}</td></tr>`;
              })
              .join("");
            return `<div class="work"><h4><span class="num">3-${gi + 1}-${wi + 1}</span> ${name}</h4><table class="kv">${rows}</table></div>`;
          })
          .join("");
        return `<div class="group"><h3><span class="num">3-${gi + 1}</span> ${esc(g.label)}</h3>${items}</div>`;
      })
      .join("")
  );
}

const CSS = `
@page { size: A4; margin: 18mm 16mm 20mm; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: "Plex Arabic", "IBM Plex Sans Arabic", Tahoma, Arial, sans-serif; color: #222; font-size: 11pt; line-height: 1.85; direction: rtl; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
@media screen { body { max-width: 210mm; margin: 0 auto; padding: 18mm 16mm; background: #fff; } html { background: #F7F4EF; } }
h1 { font-size: 19pt; font-weight: 700; text-align: center; margin: 0 0 10px; letter-spacing: 0; }
h2 { font-size: 12.5pt; font-weight: 700; margin: 0 0 6px; padding-bottom: 3px; border-bottom: 1.5px solid #C6A45C; break-after: avoid; }
h3 { font-size: 11.5pt; font-weight: 700; margin: 10px 0 4px; break-after: avoid; }
h3 small { font-weight: 400; color: #555; }
h4 { font-size: 11pt; font-weight: 700; margin: 8px 0 4px; break-after: avoid; }
p { margin: 0 0 6px; text-align: justify; }
.head { border-bottom: 2.5px solid #222; padding-bottom: 8px; margin-bottom: 14px; }
.meta { width: 100%; border-collapse: collapse; }
.meta td { width: 50%; padding: 4px 8px; border: 1px solid #d9d3c7; }
.meta span { color: #555; margin-left: 8px; font-size: 10pt; }
.parties { display: flex; gap: 12px; margin-bottom: 12px; }
.party { flex: 1; border: 1px solid #d9d3c7; padding: 4px 10px 8px; }
.party h3 { margin-top: 4px; }
.block, .preamble, .article, .annexes { margin-bottom: 14px; }
table.kv { width: 100%; border-collapse: collapse; }
table.kv th { width: 30%; text-align: right; vertical-align: top; font-weight: 500; color: #444; padding: 3px 6px; border-bottom: 1px solid #ece7dd; background: #faf8f4; }
table.kv td { padding: 3px 8px; border-bottom: 1px solid #ece7dd; vertical-align: top; }
.party table.kv th { width: 38%; }
table.grid { width: 100%; border-collapse: collapse; margin: 6px 0; }
table.grid th, table.grid td { border: 1px solid #cfc7b8; padding: 4px 8px; text-align: right; vertical-align: top; }
table.grid th { background: #f3efe7; font-weight: 700; }
table.grid .n { width: 34px; text-align: center; }
table.grid .amt { width: 34%; }
tr, .work { break-inside: avoid; }
.group { margin-top: 6px; }
.work { margin: 0 0 8px; padding-right: 8px; border-right: 2px solid #e5dccb; }
.tech { font-weight: 400; color: #666; font-size: 9.5pt; direction: ltr; unicode-bidi: isolate; }
ol.clauses { margin: 0; padding-right: 22px; }
ol.clauses li { margin-bottom: 4px; text-align: justify; }
.signatures { break-inside: avoid; margin: 18px 0 16px; }
.num { display: inline-block; direction: ltr; unicode-bidi: isolate; margin-left: 4px; }
.keep { break-after: avoid; }
.signatures table { width: 100%; border-collapse: collapse; }
.signatures td { width: 50%; vertical-align: top; padding: 10px 12px 16px; border: 1px solid #cfc7b8; }
.sl { font-weight: 700; margin-bottom: 8px; }
.sr { margin: 10px 0; min-height: 22px; border-bottom: 1px dotted #999; }
.sr span { color: #555; }
.annexes ol { margin: 0; padding-right: 22px; }
.small { font-size: 9.5pt; color: #555; }
.draft { border: 1.5px dashed #A63D32; color: #A63D32; text-align: center; padding: 4px; margin-bottom: 10px; font-weight: 700; font-size: 10pt; }
`;
