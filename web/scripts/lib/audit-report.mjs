// يبني report.md (بالعربية) و index.html (معرض اللقطات) من نتائج scripts/audit-ui.mjs
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const md = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");

/** يجمع عناصر متشابهة عبر الصفحات: المفتاح ← { count, pages:Set, sample } */
function group() {
  const m = new Map();
  return {
    add(key, page, sample) {
      const g = m.get(key) ?? { key, count: 0, pages: new Set(), sample };
      g.count++;
      g.pages.add(page);
      m.set(key, g);
    },
    list: () => [...m.values()].sort((a, b) => b.pages.size - a.pages.size || b.count - a.count),
  };
}

export function buildReport(OUT, { widths, dataRuns, results, run }) {
  const pages = results.filter((r) => !r.noData);
  const contrast = group();
  const rules = group();
  const small = group();
  const tiny = group();
  const short = group();
  const focusFail = group();
  const focusDark = group();
  const overflow = [];
  const errors = [];
  let focusTotal = 0;
  let focusBad = 0;

  for (const r of pages) {
    for (const [w, d] of Object.entries(r.widths)) {
      const at = `${r.route} @${w}`;
      if (d.error) { errors.push({ at, msg: d.error }); continue; }
      if (d.errors?.length) errors.push({ at, msg: `أخطاء JavaScript: ${d.errors.join(" / ")}` });
      if (d.finalPath && d.finalPath !== r.path.split("?")[0]) errors.push({ at, msg: `حُوِّل إلى ${d.finalPath}` });
      for (const v of d.axe) {
        if (v.id === "color-contrast") {
          for (const n of v.nodes) {
            const x = n.data ?? {};
            contrast.add(`${x.fgColor ?? "?"} على ${x.bgColor ?? "?"} — ${x.contrastRatio ?? "?"}:1 (المطلوب ${x.expectedContrastRatio ?? "?"}، خط ${x.fontSize ?? "?"} ${x.fontWeight ?? ""})`, r.route, n.html);
          }
        } else rules.add(`${v.id} — ${v.help} (${v.impact})`, r.route, v.nodes[0]?.html);
      }
      if (d.layout.overflow) overflow.push({ at, scroll: d.layout.scrollWidth, offenders: d.layout.offenders });
      for (const s of d.layout.small) small.add(`${s.el} — ${s.size}px`, r.route, s.text);
      for (const t of d.layout.tiny) tiny.add(`${t.el} (${t.w}×${t.h})`, r.route, t.text);
      for (const t of d.layout.short) short.add(`${t.el} (ارتفاع ${t.h}px)`, r.route, t.text);
      if (d.focus) {
        for (const f of d.focus) {
          focusTotal++;
          if (f.ok) continue;
          focusBad++;
          const what = f.best ? `${f.best.kind} ${f.best.color} — ${f.best.ratio}:1` : f.changedBg ? "تغيّر الخلفية فقط (بلا حلقة/حد)" : "لا مؤشر ظاهر";
          const key = `${what} على خلفية ${f.bg}${f.bgImage ? " (فوق صورة)" : ""}`;
          (f.dark ? focusDark : focusFail).add(key, r.route, `${f.tag}: ${f.name}`);
        }
      }
    }
  }

  const L = [];
  const sec = (t) => L.push("", `## ${t}`, "");
  const table = (head, rows) => { L.push(`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`); for (const r of rows) L.push(`| ${r.map(md).join(" | ")} |`); };
  const pagesOf = (g, n = 6) => [...g.pages].slice(0, n).join("، ") + (g.pages.size > n ? ` و${g.pages.size - n} أخرى` : "");

  L.push("# المرحلة D1 — فحص التباين والتجاوب (بلا تعديل)", "");
  L.push(`- الصفحات: ${pages.length} مفحوصة، ${results.length - pages.length} بلا بيانات (${results.filter((r) => r.noData).map((r) => r.route).join("، ") || "—"}).`);
  L.push(`- العروض: ${widths.join(" / ")}px. مؤشر التركيز فُحص على العرض ${Math.max(...widths)}px بالتنقل بلوحة المفاتيح عبر كل عناصر الصفحة حتى التذييل (حد 160).`);
  L.push(`- بيانات الصفحات من الاختبارات: ${dataRuns.map((d) => `${d.name} ${d.pass}/${d.total}`).join("، ") || "—"}.`);
  L.push(`- البيئة: معزولة نظيفة (${run}).`);

  sec("ملخص");
  const cnt = (g) => g.list().reduce((a, x) => a + x.count, 0);
  table(["الفحص", "حالات", "صفحات متأثرة"], [
    ["تباين النص (axe color-contrast)", cnt(contrast), new Set(contrast.list().flatMap((g) => [...g.pages])).size],
    ["مخالفات axe أخرى", cnt(rules), new Set(rules.list().flatMap((g) => [...g.pages])).size],
    ["تجاوز العرض الأفقي (صفحة × عرض)", overflow.length, new Set(overflow.map((o) => o.at.split(" @")[0])).size],
    ["نص أصغر من 12px (عناصر مختلفة)", cnt(small), new Set(small.list().flatMap((g) => [...g.pages])).size],
    ["أهداف أصغر من 24px", cnt(tiny), new Set(tiny.list().flatMap((g) => [...g.pages])).size],
    ["أزرار/حقول أقل من 44px", cnt(short), new Set(short.list().flatMap((g) => [...g.pages])).size],
    [`مؤشر التركيز ضعيف أو غائب (من ${focusTotal})`, focusBad, new Set([...focusFail.list(), ...focusDark.list()].flatMap((g) => [...g.pages])).size],
    ["منها على خلفيات داكنة", cnt(focusDark), new Set(focusDark.list().flatMap((g) => [...g.pages])).size],
    ["أخطاء تحميل أو JavaScript أو تحويل", errors.length, ""],
  ]);

  sec("1. تباين النص — مجمّعاً حسب زوج الألوان");
  L.push("كل سطر زوج ألوان (نص على خلفية) بنسبته الفعلية والمطلوبة. الأزواج المتكررة تُصلح من الرموز المشتركة (D2)، والباقي صفحة بصفحة (D3).", "");
  table(["الزوج", "مرات", "صفحات", "مثال"], contrast.list().map((g) => [g.key, g.count, pagesOf(g), (g.sample ?? "").slice(0, 110)]));

  sec("2. مؤشر التركيز على الخلفيات الداكنة (التذييل وأقسام الحبر)");
  L.push("الحلقة الفولاذية #2E5E7E على الحبر #16181B تباينها 2.56:1 فقط؛ المطلوب ≥ 3:1. المقترح هنا حلقة ذهبية #C6A45C (7.51:1) أو بيضاء.", "");
  table(["المؤشر الحالي والخلفية", "مرات", "صفحات", "مثال"], focusDark.list().map((g) => [g.key, g.count, pagesOf(g), g.sample]));

  sec("3. مؤشر التركيز على الخلفيات الفاتحة");
  table(["المؤشر الحالي والخلفية", "مرات", "صفحات", "مثال"], focusFail.list().map((g) => [g.key, g.count, pagesOf(g), g.sample]));

  sec("4. تجاوز العرض الأفقي");
  if (!overflow.length) L.push("لا يوجد.");
  for (const o of overflow) L.push(`- **${o.at}** (عرض المحتوى ${o.scroll}px): ${o.offenders.map((x) => `\`${x.el}\` «${x.text}» [${x.left}→${x.right}]`).join("، ") || "—"}`);

  sec("5. نص أصغر من 12px");
  table(["العنصر والحجم", "مرات", "صفحات", "نص"], small.list().slice(0, 60).map((g) => [g.key, g.count, pagesOf(g), g.sample]));

  sec("6. أهداف اللمس");
  L.push("أصغر من 24×24px (الحد الأدنى في WCAG 2.5.8؛ الروابط داخل الفقرات مستثناة):", "");
  table(["العنصر", "مرات", "صفحات", "نص"], tiny.list().slice(0, 60).map((g) => [g.key, g.count, pagesOf(g), g.sample]));
  L.push("", "أزرار وحقول أقل من 44px (معيار المنصة min-h-11):", "");
  table(["العنصر", "مرات", "صفحات", "نص"], short.list().slice(0, 60).map((g) => [g.key, g.count, pagesOf(g), g.sample]));

  sec("7. مخالفات axe الأخرى");
  table(["القاعدة", "مرات", "صفحات", "مثال"], rules.list().map((g) => [g.key, g.count, pagesOf(g), (g.sample ?? "").slice(0, 110)]));

  sec("8. أخطاء التحميل والتحويل");
  if (!errors.length) L.push("لا يوجد.");
  for (const e of errors) L.push(`- ${e.at}: ${e.msg}`);

  writeFileSync(join(OUT, "report.md"), L.join("\n") + "\n");

  /* ── المعرض ── */
  const badge = (n, label, bad) => `<span class="b ${n ? (bad ? "bad" : "warn") : "ok"}">${label} ${n}</span>`;
  const rows = results.map((r) => {
    if (r.noData) return `<tr><th>${esc(r.route)}<small>${esc(r.role)}</small></th><td colspan="${widths.length}" class="muted">لا توجد بيانات لهذه الصفحة في بيئة الاختبار</td></tr>`;
    const cells = widths.map((w) => {
      const d = r.widths[w];
      if (!d) return "<td></td>";
      if (d.error) return `<td class="err">خطأ: ${esc(d.error.slice(0, 120))}</td>`;
      const c = d.axe.find((v) => v.id === "color-contrast")?.count ?? 0;
      const other = d.axe.filter((v) => v.id !== "color-contrast").reduce((a, v) => a + v.count, 0);
      const fb = d.focus ? d.focus.filter((x) => !x.ok).length : null;
      return `<td><a href="shots/${d.shot}" target="_blank"><img loading="lazy" src="shots/${d.shot}" alt="${esc(r.route)} ${w}px"></a><div class="bs">${badge(c, "تباين", true)}${badge(d.layout.overflow ? 1 : 0, "تجاوز", true)}${badge(d.layout.smallCount, "&lt;12px")}${badge(d.layout.tinyCount, "&lt;24px", true)}${fb === null ? "" : badge(fb, "تركيز", true)}${badge(other, "axe")}</div></td>`;
    });
    return `<tr><th>${esc(r.route)}<small>${esc(r.role)}${r.path !== r.route ? ` · ${esc(r.path)}` : ""}</small></th>${cells.join("")}</tr>`;
  });
  writeFileSync(
    join(OUT, "index.html"),
    `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>IES — فحص D1 (قبل الإصلاح)</title><style>
body{font-family:"IBM Plex Sans Arabic",Tahoma,sans-serif;margin:0;background:#F7F4EE;color:#222}
header{background:#16181B;color:#fff;padding:20px 28px}header h1{margin:0;font-size:20px}header p{margin:6px 0 0;color:#C6A45C}
main{padding:20px 28px}table{border-collapse:collapse;background:#fff;width:100%}th,td{border:1px solid #E4E0D8;padding:8px;vertical-align:top;text-align:start}
thead th{background:#F3EBDA;position:sticky;top:0}tbody th{width:220px;font-size:14px}small{display:block;color:#5F646B;font-weight:400;margin-top:4px;word-break:break-all}
img{width:180px;max-height:420px;object-fit:cover;object-position:top;border:1px solid #CFC9BD;display:block}
.bs{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}.b{font-size:12px;border-radius:99px;padding:1px 8px;border:1px solid}
.ok{color:#2F7A4D;border-color:#2F7A4D33;background:#2F7A4D0d}.warn{color:#8F6418;border-color:#8F641833;background:#8F64180d}.bad{color:#B3261E;border-color:#B3261E33;background:#B3261E0d}
.muted{color:#5F646B}.err{color:#B3261E;font-size:13px}a{color:#2E5E7E}
</style></head><body><header><h1>المرحلة D1 — فحص التباين والتجاوب (قبل أي إصلاح)</h1><p>${pages.length} صفحة × ${widths.join(" / ")}px · التقرير التفصيلي: <a style="color:#fff" href="report.md">report.md</a></p></header>
<main><table><thead><tr><th>الصفحة / الدور</th>${widths.map((w) => `<th>${w}px</th>`).join("")}</tr></thead><tbody>${rows.join("\n")}</tbody></table></main></body></html>`,
  );
}
