import { Check, CircleDashed, CircleDot } from "lucide-react";
import { coverageLabels, drawingCoverage, type CoverageStatus } from "@/lib/takeoff/drawings";
import { groupKeys, type GroupKey } from "@/lib/takeoff/types";

const icon: Record<CoverageStatus, React.ReactNode> = {
  drawings: <Check aria-hidden className="size-3.5" strokeWidth={3} />,
  partial: <CircleDot aria-hidden className="size-3.5" />,
  estimate: <CircleDashed aria-hidden className="size-3.5" />,
};
/** أزرق: من المخططات · برتقالي: تقديري */
const tone: Record<CoverageStatus, string> = {
  drawings: "border-info/40 bg-info-soft text-info",
  partial: "border-info/30 bg-white text-info",
  estimate: "border-warn/40 bg-warn-soft text-warn",
};

/** المخططات المتوفرة والناقصة وأثرها على كل مجموعة حصر */
export default function DrawingCoverage({ counts, groups }: { counts: Record<string, number>; groups?: unknown }) {
  const selected = Array.isArray(groups) && groups.length ? groupKeys.filter((g) => (groups as string[]).includes(g)) : groupKeys;
  const c = drawingCoverage(counts, selected as GroupKey[]);
  return (
    <div className="border border-info/25 bg-info-soft/50 p-4 sm:p-5">
      <p className="text-sm font-bold text-info">أثر المخططات المتوفرة على الحصر</p>
      <p className="mt-1 text-xs leading-6 text-muted">
        المخطط المعماري مطلوب. ما يتوفر مخططه يُحصر بالأبعاد الفعلية، وما ينقص يُقدَّر ويُذكر في التقرير. إن لم تتوفر إلا مخططات قليلة فمسار «بمخططات محدودة» أنسب.
      </p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {c.groups.map((g) => (
          <li key={g.key} className="flex items-center justify-between gap-3 border border-charcoal/10 bg-white px-3 py-2 text-sm">
            <span className="text-charcoal">{g.title}</span>
            <span className={`inline-flex items-center gap-1 whitespace-nowrap border px-2 py-0.5 text-[11px] ${tone[g.status]}`}>
              {icon[g.status]}
              {coverageLabels[g.status]}
            </span>
          </li>
        ))}
      </ul>
      {c.missing.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-charcoal">مخططات غير مرفقة:</p>
          <ul className="mt-1.5 space-y-1 text-xs leading-6 text-muted">
            {c.missing.map((k) => (
              <li key={k.key}>
                <span className="font-medium text-charcoal">{k.label}:</span> {k.impact}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
