import "server-only";
import { CONFIG_VERSION, type QConfig } from "@/config/quantities";
import { renderToolDocument, type DocSection } from "@/lib/tools/shared/export";
import type { QResult } from "./model";

/**
 * تقرير حصر الكميات من المخطط (PDF): ملخص، جدول الكميات، ثم كل قسم ببنوده (البند، الوحدة، الكمية، المعادلة)،
 * والتنبيهات والافتراضات. يعيد استعمال قالب مستندات الأدوات (lib/tools/shared/export.ts) بهوية IES.
 */
export async function renderTakeoffReport(r: QResult, cfg: QConfig, opts: { fileName: string; missing: string[]; preparedBy?: string | null }) {
  const sections: DocSection[] = [];
  const estimates = r.sections.flatMap((s) => s.lines).filter((l) => l.estimate);

  sections.push({
    title: "جدول الكميات",
    note: "كميات بلا أسعار. الكميات المؤشرة «مستخرجة من المخطط» أو «قيمة افتراضية» تحتاج مراجعة مهندس قبل اعتمادها.",
    table: {
      head: ["التسلسل", "البند", "الوحدة", "الكمية", "المصدر"],
      rows: r.boq.map((b) => [b.no, b.description, b.unit, b.qty, b.note || srcText(b.src)]),
      numeric: [3],
    },
  });

  for (const s of r.sections) {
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
            head: ["البند", "الوحدة", "الصافي", "الهدر", "الكمية", "المعادلة المستخدمة"],
            rows: lines.map((l) => [l.title.trim(), l.unit, l.net, l.wastePct ? `${l.wastePct}%` : "—", l.qty, l.formula]),
            numeric: [2, 4],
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

  const notes = [...r.warnings, ...opts.missing.map((m) => `ينقص في الأسس: ${m}`)];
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
        ["وزن متر الحديد", `القطر² ÷ ${cfg.rebar.weightDivisor.value} كغم`],
        ["نسخة الإعدادات", CONFIG_VERSION],
      ],
    },
  });

  return renderToolDocument({
    title: "تقرير حصر الكميات من المخطط",
    subtitle: opts.fileName,
    badge: "حصر من المخطط — يحتاج مراجعة",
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

function srcText(src: string) {
  return src === "user" ? "أدخلها المستخدم" : src === "plan-table" ? "جدول المخطط" : src === "plan" ? "مستخرجة من المخطط" : "قيمة افتراضية";
}
