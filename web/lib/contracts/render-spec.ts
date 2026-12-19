import { fmtMoney } from "./clauses";
import { detailLabels, specTypeInfo } from "./library";
import { houseActive, houseItemText, houseTypeInfo, isHouseType } from "./house";
import { activeGroups, clausesFor, conditionsFor, execLabels, inContract, isHouse, startLabels, supplyLabels, toNumber, type Party, type SpecData } from "./spec";
import { letterhead } from "@/lib/print/brand";
import { contractCss, esc, fmtContractDate, para } from "./style";
import { amountInWords } from "./words";

/**
 * مستند عقد المواصفات بالصيغة الرسمية العراقية.
 * تظهر فقط الفقرات المتفق عليها؛ غير المشمولة وغير المنطبقة وغير المُجاب عنها لا تظهر.
 */

export type RenderOptions = { number?: string | null; pages?: number | null; fontCss?: string; draft?: boolean };

const scopePhrase: Record<string, string> = {
  turnkey: "أعمال البناء كاملةً وتسليمه جاهزاً للاستخدام (تسليم مفتاح)",
  structure: "أعمال الهيكل الإنشائي",
  finishes: "أعمال التشطيبات",
  subcontract: "الأعمال المحددة في هذا العقد بصفته مقاولاً ثانوياً",
  specialty: "الأعمال التخصصية المحددة في هذا العقد",
};

export function specAnnexes(d: SpecData): string[] {
  const list = d.annexes.map((a) => a.trim()).filter(Boolean);
  if (d.money.method === "measured" && !list.some((a) => a.includes("الكميات"))) list.unshift("جدول الكميات وأسعار الوحدة المتفق عليها");
  return list;
}

export function renderSpecHtml(d: SpecData, opts: RenderOptions = {}): string {
  const info = specTypeInfo(d.type);
  const firstRole = info?.first ?? "صاحب العمل";
  const secondRole = info?.second ?? "المقاول";
  const annexes = specAnnexes(d);
  const scope = scopePhrase[d.type ?? "turnkey"];
  const articles: { title: string; body: string }[] = [];

  articles.push({
    title: "التمهيد والملاحق",
    body: `<p>يُعدّ التمهيد أعلاه${annexes.length ? " والملاحق المذكورة في نهاية هذا العقد" : ""} جزءاً لا يتجزأ من هذا العقد ويُقرأ معه.</p>`,
  });

  articles.push({
    title: "موضوع العقد",
    body: `<p>يتعهد الطرف الثاني بتنفيذ ${scope}${isHouse(d) ? " لدار سكنية" : ""} في المشروع المبين في التمهيد، وفق ${isHouse(d) ? "مواصفات الأعمال" : "فقرات العمل والمواصفات"} المتفق عليها في المادة (3) من هذا العقد${annexes.length ? " وملاحقه" : ""}.</p>${
      d.scopeNote?.trim() ? `<p>وصف الأعمال: ${para(d.scopeNote)}</p>` : ""
    }${d.type === "subcontract" && d.project.mainContract?.trim() ? `<p>تُنفَّذ هذه الأعمال ضمن العقد الرئيسي: ${esc(d.project.mainContract)}.</p>` : ""}
<p>كل عمل أو فقرة غير مذكورة في المادة (3) لا تُعدّ مشمولة بهذا العقد ما لم يتفق عليها الطرفان تحريرياً.</p>`,
  });

  articles.push(isHouse(d) ? { title: "مواصفات الأعمال المتفق عليها", body: renderHouseItems(d) } : { title: "فقرات العمل والمواصفات المتفق عليها", body: renderItems(d) });
  articles.push({ title: "الشروط الفنية العامة", body: `<ol class="clauses">${conditionsFor(d).map((c) => `<li>${esc(c)}</li>`).join("")}</ol>` });

  const total = toNumber(d.money.total);
  articles.push({
    title: "مبلغ العقد",
    body:
      d.money.method === "lump"
        ? `<p>مبلغ هذا العقد الإجمالي (<b>${esc(fmtMoney(d.money.total))}</b>) دينار عراقي${total ? ` (${esc(amountInWords(total))})` : ""}، وهو مبلغ مقطوع يشمل جميع الفقرات المتفق عليها في المادة (3)، ولا يجوز المطالبة بزيادته إلا عن أعمال إضافية موثقة تحريرياً.</p>`
        : `<p>تُحتسب مستحقات الطرف الثاني على أساس الكميات المنفذة فعلاً والمُذرّعة بمحضر مشترك موقّع من الطرفين، مضروبةً بأسعار الوحدة المتفق عليها في جدول الكميات والأسعار الملحق بهذا العقد.</p>${
            total ? `<p>يُقدّر مبلغ العقد تخمينياً بـ(<b>${esc(fmtMoney(d.money.total))}</b>) دينار عراقي (${esc(amountInWords(total))})، والعبرة بالكميات المنفذة فعلاً.</p>` : ""
          }`,
  });
  articles.push({
    title: "طريقة الدفع",
    body: `<p>يدفع الطرف الأول إلى الطرف الثاني مبلغ العقد على الدفعات الآتية، مقابل وصل استلام موقّع من الطرف الثاني:</p>
<table class="grid"><thead><tr><th class="n">ت</th><th>موعد الاستحقاق</th><th class="amt">المبلغ (دينار عراقي)</th></tr></thead><tbody>
${d.money.payments.map((p, n) => `<tr><td class="n">${n + 1}</td><td>${para(p.when)}</td><td class="amt">${esc(fmtMoney(p.amount))}</td></tr>`).join("\n")}
</tbody></table>`,
  });
  const start = d.duration.start === "date" ? `من تاريخ ${fmtContractDate(d.duration.startDate)}` : (startLabels[d.duration.start ?? ""] ?? "…");
  articles.push({
    title: "مدة التنفيذ",
    body: `<p>يلتزم الطرف الثاني بإنجاز الأعمال موضوع هذا العقد وتسليمها خلال مدة (<b>${esc(d.duration.days)}</b>) يوماً تبدأ ${esc(start)}، ولا تُمدد هذه المدة إلا باتفاق تحريري بين الطرفين.</p>`,
  });

  for (const c of clausesFor(d)) {
    const e = d.clauses[c.key];
    if (!c.always && e?.has !== true) continue;
    const lines = c.text(e?.fields ?? {}).map((t) => esc(t));
    articles.push({ title: c.title, body: lines.length === 1 ? `<p>${lines[0]}</p>` : `<ol class="clauses">${lines.map((l) => `<li>${l}</li>`).join("")}</ol>` });
  }
  for (const c of d.customClauses) {
    if (!c.title?.trim() && !c.text?.trim()) continue;
    articles.push({ title: c.title?.trim() ?? "", body: `<p>${para(c.text)}</p>` });
  }

  const count = articles.length + 1;
  const place = d.project.governorate ? `في ${esc(d.project.governorate)} ` : "";
  articles.push({
    title: "أحكام ختامية",
    body: `<ol class="clauses">
<li>تسري أحكام القانون المدني العراقي رقم (40) لسنة 1951 فيما لم يرد به نص في هذا العقد.</li>
<li>لا يُعتد بأي تعديل أو إضافة على هذا العقد ما لم يكن تحريرياً وموقعاً من الطرفين.</li>
<li>حُرّر هذا العقد ${place}بتاريخ ${fmtContractDate(d.contractDate)}، ويتكون من (${count}) مادة${opts.pages ? ` و(${opts.pages}) صفحة` : ""}، من نسختين أصليتين بيد كل طرف نسخة للعمل بموجبها.</li>
</ol>`,
  });

  const title = (isHouse(d) ? houseTypeInfo(d.type)?.title : info?.title) ?? "عقد مقاولة";
  const projectRows: [string, string | undefined][] = [
    ["اسم المشروع", d.project.name],
    ["المحافظة", d.project.governorate],
    ["الموقع", d.project.address],
    ["رقم القطعة والمقاطعة", d.project.plot],
    ["نوع البناء", d.project.buildingType],
    ["عدد الطوابق", d.project.floors],
    ["المساحة", d.project.area ? `${d.project.area} م²` : undefined],
  ];

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<title>${esc(title)}${opts.number ? ` — ${esc(opts.number)}` : ""}</title>
<style>${opts.fontCss ?? ""}${contractCss}${EXTRA_CSS}</style></head>
<body>
${opts.draft ? `<div class="draft">مسودة للمراجعة بين الطرفين — غير صالحة للتوقيع قبل إصدارها</div>` : ""}
${letterhead({ title, rows: [["رقم العقد", `<b class="num">${esc(opts.number ?? "يُحدد عند الإصدار")}</b>`], ["تاريخ التحرير", `<b>${fmtContractDate(d.contractDate)}</b>`]] })}
<section class="parties">
  ${partyBlock("الطرف الأول", firstRole, d.parties.first, false)}
  ${partyBlock("الطرف الثاني", secondRole, d.parties.second, true)}
</section>
<section class="block">
  <h2>بيانات المشروع</h2>
  <table class="kv">${projectRows
    .filter(([, v]) => v?.trim())
    .map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`)
    .join("")}</table>
</section>
<section class="preamble">
  <h2>التمهيد</h2>
  <p>لما كان الطرف الأول يرغب في تنفيذ ${scope} في المشروع المبين أعلاه${d.project.plot ? ` المرقم (${esc(d.project.plot)})` : ""}، وحيث أبدى الطرف الثاني استعداده لتنفيذها وفق فقرات العمل والمواصفات المتفق عليها في هذا العقد، وبعد أن اتفق الطرفان على تفاصيل كل فقرة منها، فقد اتفق الطرفان وهما بكامل أهليتهما المعتبرة شرعاً وقانوناً على ما يأتي:</p>
</section>
${articles.map((a, n) => `<section class="article"><h2>المادة (${n + 1}) — ${esc(a.title)}</h2>${a.body}</section>`).join("\n")}
<section class="signatures">
  <h2>التواقيع</h2>
  <table><tr>${signCell(`الطرف الأول (${firstRole})`, d.parties.first.name)}${signCell(`الطرف الثاني (${secondRole})`, d.parties.second.name)}</tr>${
    d.options.witnesses ? `<tr>${signCell("الشاهد الأول", "")}${signCell("الشاهد الثاني", "")}</tr>` : ""
  }</table>
</section>
${
  annexes.length
    ? `<section class="annexes"><h2>ملاحق العقد</h2><ol>${annexes.map((a) => `<li>${esc(a)}</li>`).join("")}</ol><p class="small">يوقّع الطرفان على كل صفحة من صفحات الملاحق.</p></section>`
    : ""
}
</body></html>`;
}

/** عقد المنزل: جدول لكل قسم (البند · النوع · المواصفة والتفاصيل) ثم الفقرات المضافة */
function renderHouseItems(d: SpecData): string {
  const h = d.house;
  if (!h) return "";
  const sections = houseActive(isHouseType(d.type) ? d.type : undefined, h);
  const extras = h.extras.filter((e) => e.title?.trim() && e.text?.trim());
  const table = (rows: string[]) =>
    `<table class="grid"><thead><tr><th class="n">ت</th><th class="hi">البند</th><th class="hk">النوع</th><th>المواصفة والتفاصيل</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
  const out = sections
    .filter((s) => s.active.length)
    .map((s, si) => {
      const rows = s.active.map((i, n) => {
        const { kind, detail } = houseItemText(i);
        return `<tr><td class="n">${n + 1}</td><td>${esc(i.title)}</td><td>${esc(kind) || "—"}</td><td>${para(detail) || "—"}</td></tr>`;
      });
      return `<div class="group"><h3><span class="num">3-${si + 1}</span> ${esc(s.label)}</h3>${table(rows)}</div>`;
    });
  if (extras.length) {
    const n0 = out.length + 1;
    const rows = extras.map((e, n) => `<tr><td class="n">${n + 1}</td><td>${esc(e.title)}</td><td>—</td><td>${para(e.text)}</td></tr>`);
    out.push(`<div class="group"><h3><span class="num">3-${n0}</span> فقرات أخرى متفق عليها</h3>${table(rows)}</div>`);
  }
  return `<p class="keep">يلتزم الطرف الثاني بتنفيذ الأعمال وفق المواصفات الآتية التي اتفق عليها الطرفان، وكل عمل غير مذكور فيها لا يُعدّ مشمولاً بهذا العقد:</p>${out.join("")}`;
}

function renderItems(d: SpecData): string {
  const groups = activeGroups(d)
    .map((g) => ({ ...g, items: g.items.filter(inContract) }))
    .filter((g) => g.items.length);
  const intro = `<p class="keep">يشمل هذا العقد فقرات العمل الآتية حصراً، وقد اتفق الطرفان على المواصفة النهائية لكل فقرة كما هي مدونة أدناه:</p>`;
  return (
    intro +
    groups
      .map((g, gi) => {
        const gs = d.groups[g.key];
        const resp =
          !g.def?.always && gs?.supply && gs?.exec
            ? `<p class="resp"><b>توفير المواد:</b> ${esc(supplyLabels[gs.supply])} · <b>التنفيذ:</b> ${esc(gs.exec === "other" ? gs.execOther : execLabels[gs.exec])}</p>`
            : "";
        const items = g.items
          .map((i, ii) => {
            const rows: string[] = [`<tr><th>المواصفة المتفق عليها</th><td>${para(i.state.final)}</td></tr>`];
            for (const k of Object.keys(detailLabels) as (keyof typeof detailLabels)[]) {
              const v = i.state.details?.[k];
              if (v?.trim()) rows.push(`<tr><th>${detailLabels[k]}</th><td>${para(v)}</td></tr>`);
            }
            if (i.state.notes?.trim()) rows.push(`<tr><th>ملاحظات</th><td>${para(i.state.notes)}</td></tr>`);
            return `<div class="work"><h4><span class="num">3-${gi + 1}-${ii + 1}</span> ${esc(i.title)}</h4><table class="kv">${rows.join("")}</table></div>`;
          })
          .join("");
        return `<div class="group"><h3><span class="num">3-${gi + 1}</span> ${esc(g.label)}</h3>${resp}${items}</div>`;
      })
      .join("")
  );
}

function partyBlock(label: string, role: string, p: Party, contractor: boolean) {
  const rows: [string, string | undefined][] = [
    ["الاسم", p.name],
    ["رقم البطاقة الوطنية", p.idNumber],
    ...(contractor ? ([["هوية المقاول أو إجازة المقاولة", p.license]] as [string, string | undefined][]) : []),
    ["العنوان", p.address],
    ["رقم الهاتف", p.phone],
    ["يمثله", p.representative],
  ];
  return `<div class="party"><h3>${label} <small>(${esc(role)})</small></h3><table class="kv">${rows
    .filter(([, v]) => v?.trim())
    .map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`)
    .join("")}</table></div>`;
}

function signCell(label: string, name: string | undefined) {
  return `<td><div class="sl">${esc(label)}</div><div class="sr"><span>الاسم:</span> ${esc(name ?? "")}</div><div class="sr"><span>التوقيع:</span></div><div class="sr"><span>التاريخ:</span></div></td>`;
}

const EXTRA_CSS = `
table.grid .hi { width: 26%; }
table.grid .hk { width: 22%; }
.resp { font-size: 10pt; color: #5A6473; background: #F4F7FB; border: 1px solid #E3E8EF; padding: 3px 8px; margin: 2px 0 8px; }
`;
