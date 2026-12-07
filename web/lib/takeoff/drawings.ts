import { groupTitles, type GroupKey } from "./types";

/**
 * مسار «حصر كميات بمخططات كاملة»: أي مخطط يغطي أي مجموعة حصر، وما أثر غيابه (المعماري مطلوب دائماً).
 * لا يُشترط وجود كل المخططات لإرسال الطلب — نوضح للعميل والفريق ما يُحصر بالأبعاد الفعلية وما يُقدَّر.
 */

export type DrawingKind = { key: string; label: string; covers: GroupKey[]; impact: string };

export const drawingKinds: DrawingKind[] = [
  {
    key: "f_architectural",
    label: "المخططات المعمارية",
    covers: ["masonry", "plaster", "tiling", "paint", "openings", "extras"],
    impact: "أساس الحصر: بدونها تُقدَّر الجدران والتشطيبات والفتحات من المساحات فقط.",
  },
  { key: "f_structural", label: "المخططات الإنشائية", covers: ["structure"], impact: "بدونها تُقدَّر الخرسانة والحديد بمعدلات لكل م² بدل أبعاد العناصر وجداول التسليح." },
  { key: "f_electrical", label: "المخططات الكهربائية", covers: ["electrical"], impact: "بدونها تُقدَّر النقاط وأطوال التمديدات من المساحة." },
  { key: "f_plumbing", label: "المخططات الصحية", covers: ["plumbing", "insulation"], impact: "بدونها تُقدَّر التجهيزات والأنابيب من عدد الحمامات والمطابخ." },
  { key: "f_facades", label: "مخططات الواجهات", covers: ["extras", "plaster", "paint"], impact: "بدونها تُقدَّر مساحة الواجهة وتشطيبها من أبعاد البناء." },
  { key: "f_details", label: "التفاصيل والمقاطع", covers: ["structure", "insulation", "tiling"], impact: "بدونها تُعتمد طبقات ومقاطع نموذجية (عزل، تبليط، درج)." },
];

export type CoverageStatus = "drawings" | "partial" | "estimate";
export type GroupCoverage = { key: GroupKey; title: string; status: CoverageStatus; from: string[] };

/** حالة كل مجموعة حسب المخططات المرفوعة */
export function drawingCoverage(counts: Record<string, number>, groups: GroupKey[]): { groups: GroupCoverage[]; missing: DrawingKind[]; present: DrawingKind[] } {
  const present = drawingKinds.filter((k) => (counts[k.key] ?? 0) > 0);
  const missing = drawingKinds.filter((k) => !(counts[k.key] ?? 0));
  const out = groups.map((g) => {
    const need = drawingKinds.filter((k) => k.covers.includes(g));
    const have = need.filter((k) => present.includes(k));
    const status: CoverageStatus = !have.length ? "estimate" : have.length === need.length ? "drawings" : "partial";
    return { key: g, title: groupTitles[g], status, from: have.map((k) => k.label) };
  });
  return { groups: out, missing, present };
}

export const coverageLabels: Record<CoverageStatus, string> = {
  drawings: "من المخططات",
  partial: "جزئياً من المخططات",
  estimate: "تقديري (لا يوجد مخطط)",
};
