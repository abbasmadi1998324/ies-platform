import "server-only";
import { CONFIG_VERSION, type QConfig } from "@/config/quantities";
import { renderToolDocument, type DocSection } from "@/lib/tools/shared/export";
import type { QModel, QResult } from "./model";
import { reviewLabels, type ReviewStatus } from "./review";
import type { DimCheck } from "./plan/scale";
import { planSvg } from "./plan-svg";
import { materialSummary, modeLabels, modeSections, type TakeoffMode } from "./material-summary";
import { roomNo } from "./engine/rooms";
import { openingNo, wallNo } from "./engine/walls";

/** بيانات المخطط والمعايرة وحالة المراجعة للتقرير */
export type ReportPlan = {
  model: QModel;
  status: ReviewStatus;
  /** اسم المعتمد عند «مراجعة هندسياً» */
  approvedBy?: string | null;
  scale: { method: string; metersPerUnit: number; detail?: string | null } | null;
  dimCheck: DimCheck[];
  page?: number;
  pages?: number;
};

/**
 * تقرير حصر الكميات من المخطط (PDF): ملخص، جدول الكميات، ثم كل قسم ببنوده (البند، الوحدة، الكمية، المعادلة)،
 * والتنبيهات والافتراضات. يعيد استعمال قالب مستندات الأدوات (lib/tools/shared/export.ts) بهوية IES.
 */
export async function renderTakeoffReport(r: QResult, cfg: QConfig, opts: { fileName: string; missing: string[]; preparedBy?: string | null; plan?: ReportPlan; mode?: TakeoffMode }) {
  const mode = opts.mode;
  // تقرير الهيكل/التشطيبات: الفقرات وكميات موادها وتفصيلها والمجموع فقط — بلا صورة ولا معادلات ولا جداول مدخلات
  if (mode && opts.plan) return renderSimpleReport(r, cfg, { ...opts, mode, plan: opts.plan });
  const sections: DocSection[] = [];
  const keep = mode ? new Set<string>(modeSections[mode]) : null;
  const P = opts.plan;
  const low = cfg.general.lowConfidence.value;

  if (P) {
    const svg = planSvg(P.model);
    const bad = P.dimCheck.filter((c) => !c.ok);
    const okN = P.dimCheck.length - bad.length;
    const maxOk = Math.max(0, ...P.dimCheck.filter((c) => c.ok).map((c) => Math.abs(c.diffPct)));
    sections.push({
      title: "المخطط ومقياس الرسم",
      note: `${reviewLabels[P.status].title}${P.status === "approved" && P.approvedBy ? ` — اعتمدها: ${P.approvedBy}` : ""}. ${reviewLabels[P.status].note}`,
      html:
        (svg ? `<div style="border:1px solid #E3E8EF;padding:2mm;margin:2mm 0;break-inside:avoid">${svg}<p class="muted" style="font-size:8.5pt;margin:1mm 0 0">الأحمر جدار خارجي، والأزرق داخلي. الأرقام تطابق أرقام الجداول.</p></div>` : "") +
        `<table><tbody>
<tr><th>طريقة المقياس</th><td>${esc(P.scale?.method ?? "غير محدد")}</td></tr>
<tr><th>المقياس المعتمد</th><td class="num">${P.scale ? `${(P.scale.metersPerUnit * 100).toFixed(4)} سم لكل وحدة رسم` : "—"}</td></tr>
${P.scale?.detail ? `<tr><th>تفاصيل المعايرة</th><td>${esc(P.scale.detail)}</td></tr>` : ""}
<tr><th>مطابقة الأبعاد المكتوبة</th><td>${P.dimCheck.length ? `${okN} من ${P.dimCheck.length} مطابق${bad.length ? `، ${bad.length} يحتاج مراجعة` : ""}` : "لا أبعاد مكتوبة مقروءة في المخطط"}</td></tr>
${P.pages && P.pages > 1 ? `<tr><th>المخطط داخل الملف</th><td>${P.page} من ${P.pages}</td></tr>` : ""}
</tbody></table>`,
      table: bad.length
        ? {
            caption: "الأبعاد المتعارضة (تحتاج مراجعة)",
            head: ["المكتوب (م)", "المقاس (م)"],
            rows: bad.map((c) => [Number(c.value.toFixed(2)), Number(c.measured.toFixed(2))]),
            numeric: [0, 1],
          }
        : undefined,
    });

    // العناصر التي تحتاج مراجعة: ثقة منخفضة أو قيمة افتراضية
    const rev: (string | number)[][] = [];
    const why = (src: string) => (src === "default" ? "قيمة افتراضية — أكّدها" : "قراءة غير واضحة من المخطط — راجعها");
    const lowV = (v: { src: string; conf?: number | null }) => v.src === "default" || (v.src === "plan" && v.conf !== null && v.conf !== undefined && v.conf < low);
    P.model.walls.forEach((w, i) => {
      if (lowV(w.geo)) rev.push([wallNo(i), "جدار", why(w.geo.src)]);
      else if (lowV(w.t)) rev.push([wallNo(i), "سماكة جدار", why(w.t.src)]);
    });
    P.model.rooms.forEach((rm, i) => lowV(rm.geo) && rev.push([roomNo(i), `غرفة ${rm.name}`, why(rm.geo.src)]));
    P.model.openings.forEach((o, i) => lowV(o.geo) && rev.push([openingNo(i), o.type === "door" ? "باب" : o.type === "window" ? "شباك" : "فتحة", why(o.geo.src)]));
    if (P.model.floor.height.src === "default") rev.push(["—", `ارتفاع الطابق ${P.model.floor.height.v} م`, "قيمة افتراضية"]);
    if (P.model.floor.slab.src === "default") rev.push(["—", `سمك السقف ${P.model.floor.slab.v} م`, "قيمة افتراضية"]);
    if (rev.length)
      sections.push({
        title: "القياسات التي تحتاج مراجعة",
        note: "عناصر قراءتها من المخطط غير واضحة أو بقيمة افتراضية. صحّحها أو أكّدها قبل اعتماد الكميات.",
        table: { head: ["الرقم", "العنصر", "السبب"], rows: rev },
      });
  }
  const estimates = r.sections.flatMap((s) => s.lines).filter((l) => l.estimate);

  // ملخص كل مادة: تفصيلها ثم المجموع النهائي
  if (mode && P) {
    for (const g of materialSummary(P.model, cfg, r, mode)) {
      const rows: (string | number)[][] = g.rows.map((x) => [x.label, x.qty, x.unit]);
      if (g.total) rows.push([`◄ ${g.total.label}`, g.total.qty, g.total.unit]);
      for (const x of g.extra ?? []) rows.push([x.label, x.qty, x.unit]);
      sections.push({ title: g.title, table: { head: ["البند", "الكمية", "الوحدة"], rows, numeric: [1] } });
    }
  }

  sections.push({
    title: "جدول الكميات",
    note: "كميات بلا أسعار، محسوبة من أطوال المخطط ومساحاته ومدخلات المشروع.",
    table: {
      head: ["التسلسل", "البند", "الوحدة", "الكمية"],
      rows: r.boq.filter((b) => !keep || keep.has(b.section)).map((b) => [b.no, b.description, b.unit, b.qty]),
      numeric: [3],
    },
  });

  for (const s of r.sections) {
    if (keep && !keep.has(s.key)) continue;
    const lines = s.lines.filter((l) => !l.estimate);
    if (!lines.length && !s.tables.some((t) => t.rows.length)) continue;
    const parts: string[] = [];
    for (const t of s.tables) {
      if (!t.rows.length) continue;
      parts.push(
        `<table><caption>${esc(t.title)}</caption><thead><tr>${t.columns.map((c) => `<th>${esc(c.label)}${c.unit ? ` (${esc(c.unit)})` : ""}</th>`).join("")}</tr></thead><tbody>${t.rows
          .map((row) => `<tr>${t.columns.map((c) => `<td>${esc(cellText(row[c.key]))}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`,
      );
    }
    sections.push({
      title: s.title,
      html: parts.join(""),
      table: lines.length
        ? {
            head: ["البند", "الوحدة", "الكمية", "الهدر", "طريقة الحساب"],
            rows: lines.map((l) => [l.title.trim(), l.unit, l.qty, l.wastePct ? `${l.wastePct}%` : "—", l.formula]),
            numeric: [2],
          }
        : undefined,
    });
  }

  if (estimates.length) {
    sections.push({
      title: "تقديرات أولية (ليست كميات نهائية)",
      note: "عناصر لم تُدخل تفاصيل تسليحها: قُدّرت بنسب الإعدادات للاسترشاد فقط، ولا تدخل جدول الكميات.",
      table: { head: ["البند", "الوحدة", "الكمية", "المعادلة"], rows: estimates.map((l) => [l.title, l.unit, l.qty, l.formula]), numeric: [2] },
    });
  }

  const notes = [...r.warnings.filter((w) => !w.includes("ثقة")), ...opts.missing.map((m) => `ينقص في الأسس: ${m}`)];
  if (r.indicators.length || notes.length) {
    sections.push({
      title: "التدقيق والتنبيهات",
      table: r.indicators.length
        ? { head: ["المؤشر", "القيمة", "المعتاد", "الحالة"], rows: r.indicators.map((i) => [i.label, `${i.value} ${i.unit}`, `${i.min}–${i.max}`, i.ok ? "ضمن المعتاد" : "خارج المعتاد — راجع"]) }
        : undefined,
      html: notes.length ? `<ul>${notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : "",
    });
  }

  sections.push({
    title: "المعاملات المستخدمة",
    table: {
      head: ["المعامل", "القيمة"],
      rows: [
        ["أبعاد الطابوقة (ط × ع × س)", `${cfg.brick.l.value} × ${cfg.brick.w.value} × ${cfg.brick.h.value} م`],
        ["سمك المفصل (المونة)", `${cfg.brick.joint.value} م`],
        ["هدر الطابوق", `${cfg.brick.waste.value}%`],
        ["خلطة المونة", `1:${cfg.mortar.sand.value}`],
        ["سمك اللبخ السمنتي / البياض الجصي", `${cfg.plaster.cementThickness.value} / ${cfg.plaster.gypsumThickness.value} م`],
        ["الصبغ", `${cfg.paint.coats.value} وجه، تغطية ${cfg.paint.coverage.value} م²/لتر للوجه`],
        ["هدر البلاط", `${cfg.tiles.waste.value}%`],
        ["خصم الفتحات", cfg.openings.deductMinArea.value > 0 ? `تُخصم الفتحات الأكبر من ${cfg.openings.deductMinArea.value} م² فقط` : "تُخصم كل الفتحات من مساحات الجدران"],
        ["الجدار المشترك بين غرفتين", "يُحسب في أطوال وكميات البناء مرة واحدة، ويُلبَّخ من وجهيه (وجه في كل غرفة)"],
        ...(r.sections.some((s) => s.lines.some((l) => l.key === "rebar.total" && l.unit === "طن" && l.wastePct))
          ? ([["الحديد", `حجم خرسانة العنصر × نسبة كغم/م³، وهدر ${cfg.rebar.waste.value}% على المجموع`]] as [string, string][])
          : ([["وزن متر الحديد", `القطر² ÷ ${cfg.rebar.weightDivisor.value} كغم`]] as [string, string][])),
        ["الطابوق", `${cfg.brick.perM2.value} طابوقة لكل م² من مساحة الجدار الصافية${cfg.brick.perM2Waste.value ? ` + هدر ${cfg.brick.perM2Waste.value}%` : ""}`],
        ["نسخة الإعدادات", CONFIG_VERSION],
      ],
    },
  });

  return renderToolDocument({
    title: mode ? `تقرير ${modeLabels[mode]} من المخطط` : "تقرير حصر الكميات من المخطط",
    subtitle: opts.fileName,
    badge: P ? reviewLabels[P.status].title : "حصر من المخطط — يحتاج مراجعة",
    meta: [
      ["المساحة المبنية", `${r.builtArea.total} م² (${r.builtArea.floors} طابق)`],
      ["المخطط", opts.fileName],
      ...(opts.preparedBy ? ([["أعدّه", opts.preparedBy]] as [string, string][]) : []),
    ],
    sections,
    footerNote: "الكميات محسوبة آلياً من المخطط والمدخلات والمعادلات المعروضة، ولا تُعد حصراً معتمداً قبل مراجعة مهندس.",
  });
}

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function cellText(c: unknown): string {
  if (c && typeof c === "object" && "v" in (c as Record<string, unknown>)) return String((c as { v: unknown }).v);
  return c === undefined || c === null ? "—" : String(c);
}

/** التقرير المبسّط: لكل فقرة جدول (البند، الكمية، الوحدة) ثم المجموع، ثم المواد */
async function renderSimpleReport(r: QResult, cfg: QConfig, opts: { fileName: string; preparedBy?: string | null; plan: ReportPlan; mode: TakeoffMode }) {
  const groups = materialSummary(opts.plan.model, cfg, r, opts.mode);
  // جدول واحد لكل فقرة: التفصيل ⇐ المجموع ⇐ المواد أو المجاميع المكمّلة (بالترتيب نفسه في كل الطرق)
  const sections: DocSection[] = groups.map((g) => {
    const rows: (string | number)[][] = g.rows.map((x) => [x.label, x.qty, x.unit]);
    if (g.total) rows.push([`المجموع — ${g.total.label}`, g.total.qty, g.total.unit]);
    for (const x of (g.extra ?? []).filter((x) => x.qty > 0)) rows.push([x.label, x.qty, x.unit]);
    return { title: g.title, table: { head: ["البند", "الكمية", "الوحدة"], rows, numeric: [1] } };
  });
  // الصفحة الأولى: المجاميع الكبيرة ورسم نظيف للمخطط بأسماء الغرف ومساحاتها
  const heads = groups.filter((g) => g.total && g.key !== "walls").slice(0, 4);
  const svg = planSvg(opts.plan.model, true);
  if (heads.length || svg)
    sections.unshift({
      title: "الملخص",
      html:
        (heads.length
          ? `<div style="display:grid;grid-template-columns:repeat(${heads.length},1fr);gap:3mm;margin:2mm 0 4mm">${heads
              .map(
                (g) =>
                  `<div style="background:#0B2545;color:#fff;padding:3.5mm 4mm;border-radius:2mm;break-inside:avoid"><div style="font-size:9pt;opacity:.8">${esc(g.title)}</div><div style="font-size:16pt;font-weight:700;direction:ltr;text-align:right">${g.total!.qty.toLocaleString("en-US")} <span style="font-size:9.5pt;color:#D9B26A">${esc(g.total!.unit)}</span></div></div>`,
              )
              .join("")}</div>`
          : "") + (svg ? `<div style="border:1px solid #E3E8EF;border-radius:2mm;padding:3mm;break-inside:avoid">${svg}</div>` : ""),
    });
  if (!sections.length) sections.push({ title: "لا كميات", note: opts.mode === "structure" ? "لم تُضف عناصر إنشائية ولا جدران." : "لا فضاءات لحساب التشطيبات." });
  const m = opts.plan.model;
  return renderToolDocument({
    title: `تقرير ${modeLabels[opts.mode]}`,
    subtitle: opts.fileName,
    badge: reviewLabels[opts.plan.status].title,
    meta: [
      ["المساحة المبنية", `${r.builtArea.total} م² (${r.builtArea.floors} طابق)`],
      ["ارتفاع الطابق", `${m.floor.height.v} م`],
      ["المخطط", opts.fileName],
      ...(opts.preparedBy ? ([["أعدّه", opts.preparedBy]] as [string, string][]) : []),
    ],
    sections,
    footerNote: "كميات بلا أسعار محسوبة من أطوال المخطط ومساحاته ومدخلات المشروع. راجعها قبل الاعتماد.",
  });
}
