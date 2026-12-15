import { brand } from "@/lib/brand";
import { basisLabels, basisShort, groupTitles, type Basis } from "./types";
import { labelOf, options, spaceArea, totalArea } from "./input";
import { rateCategoryTitles } from "./rates";
import type { LoadedEstimate } from "./server";

/** مستند HTML مستقل (RTL، خط مضمّن، بدون موارد خارجية) لتوليد ملف PDF للتقرير */

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const n = (v: number | null | undefined) => (v === null || v === undefined ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: 2 }));
const tag = (b: Basis) => `<span class="b b-${b}">${esc(basisShort[b])}</span>`;

export function renderEstimateHtml(e: LoadedEstimate, fontCss: string): string {
  const { input: d, result: r } = e;
  const date = new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { dateStyle: "medium", timeZone: "Asia/Baghdad" }).format(e.createdAt);
  const pending = e.rates.filter((x) => !x.approved).length;
  const v2 = d.spaces.length > 0;
  const dv = (k: string) => r.derived.find((x) => x.key === k)?.value;

  const info = [
    ["اسم المشروع", d.project.name],
    ["صاحب المشروع", d.project.owner],
    ["الهاتف", `<span dir="ltr">${esc(d.project.phone)}</span>`],
    ["الموقع", [d.project.governorate, d.project.location].filter(Boolean).join(" — ") || "—"],
    ["نوع المشروع", "بيت سكني"],
    ["مساحة الأرض", d.project.landArea ? `${n(d.project.landArea)} م²` : "—"],
    ["واجهة × عمق الأرض", d.project.frontage && d.project.depth ? `${n(d.project.frontage)} × ${n(d.project.depth)} م` : "—"],
    v2 ? ["الفضاءات / الحمامات / المطابخ", `${dv("spaces") ?? "—"} / ${dv("baths") ?? "—"} / ${dv("kitchens") ?? "—"}`] : ["الحمامات / المطابخ", `${d.rooms.bathrooms ?? "—"} / ${d.rooms.kitchens ?? "—"}`],
    ["المخطط المعماري", d.plan?.name ?? "—"],
  ];

  const list = (items: string[]) => (items.length ? `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="muted">—</p>`);

  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(e.number)}</title><style>
${fontCss}
@page{size:A4}
*{box-sizing:border-box}
body{font-family:"Plex Arabic",Tahoma,sans-serif;color:#222222;font-size:10.5pt;line-height:1.7;margin:0}
h1{font-size:17pt;margin:0 0 2mm}
h2{font-size:13pt;margin:8mm 0 3mm;padding-inline-start:3mm;border-inline-start:3px solid #C6A45C;break-after:avoid}
h3{font-size:11.5pt;margin:5mm 0 2mm;break-after:avoid}
.head{border-bottom:2px solid #222222;padding-bottom:4mm;margin-bottom:4mm;display:flex;justify-content:space-between;align-items:flex-end;gap:6mm}
.muted{color:#6b6b6b}
.note{border:1px solid #C6A45C;background:#F7F4EE;padding:3mm 4mm;margin:3mm 0}
table{width:100%;border-collapse:collapse;margin:2mm 0;font-size:9.5pt}
th{background:#F7F4EE;text-align:start;font-weight:700;padding:1.6mm 2mm;border:1px solid #ddd}
td{padding:1.4mm 2mm;border:1px solid #e3e3e3;vertical-align:top}
tr{break-inside:avoid}
.num{font-variant-numeric:tabular-nums;direction:ltr;text-align:right;white-space:nowrap}
.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:0;border:1px solid #e3e3e3}
.grid div{padding:2mm 3mm;border-bottom:1px solid #eee}
.grid dt{color:#6b6b6b;font-size:9pt}.grid dd{margin:0}
.b{display:inline-block;padding:0 1.4mm;border:1px solid #999;font-size:9pt;line-height:1.5;white-space:nowrap}
.b-measured{background:#EEF4FA;color:#2C5A85;border-color:#9DB6CE}
.b-derived{background:#EDF6F0;color:#2E6A4C;border-color:#A2C7B3}
.b-estimated{background:#FDF3E5;color:#9A560F;border-color:#E3BE8E}
.svc th{background:#F3F0FA;color:#5B4791}
.inp th{background:#EEF4FA;color:#2C5A85}
.svcnote{border:1px solid #CFC5E6;background:#F3F0FA;color:#5B4791;padding:2mm 3mm;font-size:9pt}
.b-unavailable{border-style:dashed;color:#6b6b6b}
.item td{background:#fafafa;font-weight:700}
.mat td:first-child{padding-inline-start:6mm}
ul{margin:1mm 0;padding-inline-start:5mm}
.legend span{margin-inline-end:4mm}
/* سطر الشرح تحت الفقرة (طريقة الحساب / المعلومة الناقصة) — لا يقل عن 9pt */
.sub{font-weight:400;font-size:9pt}
</style></head><body>
<div class="head"><div><p class="muted" style="margin:0">${esc(`${brand.short} — ${brand.fullName}`)}</p><h1>${v2 ? "تقرير حصر كميات بمخططات محدودة" : "تقرير حصر كميات تقديري"}</h1><p style="margin:0">${esc(e.title)}</p></div>
<div style="text-align:left"><p style="margin:0" dir="ltr">${esc(e.number)}</p><p class="muted" style="margin:0">${esc(date)}</p></div></div>

<div class="note">النتائج المعتمدة على معدلات هندسية تقديرية وليست نهائية أو مطابقة للتنفيذ. كل فقرة موسومة بمصدرها.${
    pending ? ` ${pending} من المعدلات المستخدمة قيم ابتدائية لم يعتمدها مهندس المنصة بعد.` : ""
  }</div>

<h2>1. معلومات المشروع</h2>
<dl class="grid">${info.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${k === "الهاتف" ? v : esc(v)}</dd></div>`).join("")}</dl>

<h2>2. مساحات الطوابق</h2>
<table><thead><tr><th>الطابق</th><th>مساحة البناء (م²)</th><th>الارتفاع (م)</th></tr></thead><tbody>
${d.floors.map((f) => `<tr><td>${esc(f.name)}</td><td class="num">${n(f.area)}</td><td class="num">${n(f.height)}</td></tr>`).join("")}
<tr><td><b>الإجمالي (محسوب تلقائياً)</b></td><td class="num"><b>${n(totalArea(d))}</b></td><td></td></tr></tbody></table>
${
  v2
    ? `<h3>فضاءات المخطط المعماري</h3><p class="muted">${d.extraction ? "اقتُرحت آلياً من المخطط ثم راجعها المستخدم؛ «آلي» = لم يُعدَّل." : "أُدخلت يدوياً من المخطط."}</p>
<table class="inp"><thead><tr><th>الطابق</th><th>الفضاء</th><th>النوع</th><th>الأبعاد (م)</th><th>العدد</th><th>المساحة (م²)</th><th>المصدر</th></tr></thead><tbody>
${d.spaces
  .map(
    (x) =>
      `<tr><td>${esc(d.floors.find((f) => f.id === x.floorId)?.name)}</td><td>${esc(x.name || "—")}</td><td>${esc(labelOf(options.spaceType, x.type))}</td><td class="num">${n(x.length)} × ${n(x.width)}</td><td class="num">${x.count}</td><td class="num">${n(Math.round(spaceArea(x) * 100) / 100)}</td><td>${x.source === "ai" ? "آلي" : "مراجَع"}</td></tr>`,
  )
  .join("")}</tbody></table>`
    : ""
}
<h3>قيم مشتقة تُبنى عليها الحسابات</h3>
<table><thead><tr><th>القيمة</th><th>الكمية</th><th>الوحدة</th><th>المصدر</th></tr></thead><tbody>
${r.derived.map((x) => `<tr><td>${esc(x.label)}</td><td class="num">${n(x.value)}</td><td>${esc(x.unit)}</td><td>${tag(x.basis)}</td></tr>`).join("")}</tbody></table>

<h2>3. ملخص الكميات (المواد)</h2>
<table><thead><tr><th>المادة</th><th>الكمية مع الهدر</th><th>الوحدة</th><th>المصدر</th></tr></thead><tbody>
${r.materials.map((m) => `<tr><td>${esc(m.name)}</td><td class="num">${n(m.qty)}</td><td>${esc(m.unit)}</td><td>${tag(m.basis)}</td></tr>`).join("")}</tbody></table>

<h2>4. فقرات العمل والمواد المرتبطة</h2>
${
  r.spaces?.length
    ? `<h3>ما استنتجته المنصة لكل فضاء (كهرباء وصحيات)</h3>
<table class="svc"><thead><tr><th>الفضاء</th><th>م²</th><th>إنارة</th><th>مفاتيح</th><th>برايز</th><th>صاروخية</th><th>تكييف</th><th>تلفزيون</th><th>إنترنت</th><th>مرحاض</th><th>مغسلة</th><th>شاور</th><th>مطبخ</th></tr></thead><tbody>
${r.spaces
  .map(
    (x) =>
      `<tr><td>${esc(x.name)}${x.count > 1 ? ` ×${x.count}` : ""}<div class="muted">${esc(x.type)} · ${esc(x.floor)}${x.appliances.length ? ` · ${esc(x.appliances.join("، "))}` : ""}</div></td><td class="num">${n(x.area)}</td>${[x.lighting, x.switches, x.sockets, x.power, x.ac, x.tv, x.data, x.wc, x.basin, x.shower, x.sink]
        .map((v) => `<td class="num">${v || "—"}</td>`)
        .join("")}</tr>`,
  )
  .join("")}</tbody></table>
<p class="svcnote">الأعداد لفضاء واحد. مستنتجة من وظيفة الفضاء وأبعاده ومكتبة البيانات الهندسية، وليست تفاصيل تنفيذية: تحتاج مخططاً كهربائياً وصحياً معتمداً.</p>`
    : ""
}
<p class="legend">${(Object.keys(basisLabels) as Basis[]).map((b) => `<span>${tag(b)} ${esc(basisLabels[b])} (${r.counts[b]})</span>`).join("")}</p>
${r.groups
  .map(
    (g) => `<h3>${esc(groupTitles[g.key])}</h3>
<table><thead><tr><th style="width:46%">الفقرة / المادة</th><th>صافي</th><th>الهدر</th><th>الكمية</th><th>الوحدة</th><th>المصدر</th></tr></thead><tbody>
${g.items
  .map(
    (it) =>
      `<tr class="item"><td>${esc(it.title)}${it.method ? `<div class="muted sub">${esc(it.method)}</div>` : ""}${
        it.qty === null && it.missing ? `<div class="sub">المعلومة الناقصة: ${esc(it.missing)}</div>` : ""
      }</td><td></td><td></td><td class="num">${n(it.qty)}</td><td>${esc(it.unit)}</td><td>${tag(it.basis)}</td></tr>` +
      it.materials.map((m) => `<tr class="mat"><td>${esc(m.name)}</td><td class="num">${n(m.net)}</td><td class="num">${m.wastePct}%</td><td class="num">${n(m.qty)}</td><td>${esc(m.unit)}</td><td>${tag(m.basis)}</td></tr>`).join(""),
  )
  .join("")}</tbody></table>`,
  )
  .join("")}

<h2>5. المعلومات الناقصة</h2>${list(r.missing)}
<h2>6. الافتراضات</h2>${list([...r.assumptions, ...new Set(r.groups.flatMap((g) => g.items.flatMap((i) => i.assumptions)))])}
<h2>7. الملاحظات الهندسية</h2>${list(r.notes)}

<h2>8. معدلات الاستهلاك المستخدمة</h2>
<table><thead><tr><th>المعدل</th><th>القيم</th><th>الهدر</th><th>المصدر</th><th>الحالة</th></tr></thead><tbody>
${e.rates
  .map(
    (x) =>
      `<tr><td><b>${esc(x.name)}</b><div class="muted">${esc(rateCategoryTitles[x.category])}</div></td><td>${esc(x.params.map((p) => `${p.label}: ${p.value} ${p.unit}`).join(" · ") || "—")}</td><td class="num">${x.wastePct}%</td><td class="muted">${esc(
        x.source,
      )}</td><td>${x.approved ? "معتمد" : "بانتظار الاعتماد"}<div class="muted">إصدار ${x.version} · ${esc(x.updatedAt)}</div></td></tr>`,
  )
  .join("")}</tbody></table>
<p class="muted">إصدار محرك الحساب ${esc(e.engineVersion)} · بصمة المكتبة <span dir="ltr">${esc(e.ratesFingerprint)}</span>. الحصر منفصل عن التسعير: لا تتضمن الكميات أسعار مواد أو أجور تنفيذ. للكميات من الأبعاد الفعلية: «حصر كميات بمخططات كاملة».</p>
</body></html>`;
}
