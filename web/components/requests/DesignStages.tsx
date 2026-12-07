import { Check } from "lucide-react";
import { designStages, type DesignStage } from "@/lib/requests/design-stages";

const stageTone: Record<DesignStage, string> = {
  new: "border-gold bg-gold/15 text-charcoal",
  review: "border-charcoal/15 bg-sand text-charcoal",
  info: "border-gold bg-gold/15 text-charcoal",
  pricing: "border-charcoal/15 bg-sand text-charcoal",
  work: "border-charcoal/15 bg-sand text-charcoal",
  client_review: "border-gold bg-gold/15 text-charcoal",
  revision: "border-charcoal/15 bg-sand text-charcoal",
  done: "border-charcoal bg-charcoal text-white",
};

/** شارة مرحلة طلب التصميم */
export function DesignStageBadge({ stage }: { stage: DesignStage }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap border px-2.5 py-1 text-xs font-medium ${stageTone[stage]}`}>
      {designStages.find((s) => s.key === stage)!.label}
    </span>
  );
}

/**
 * شريط مراحل طلب التصميم (8 مراحل).
 * «بانتظار معلومات» و«يحتاج تعديلات» مراحل جانبية: تظهر مكتملة فقط إن مرّ بها الطلب.
 */
export function DesignStageTracker({ stage, visited }: { stage: DesignStage; visited: Set<DesignStage> }) {
  const index = designStages.findIndex((s) => s.key === stage);
  return (
    <ol aria-label="مراحل طلب التصميم" className="grid gap-2 sm:grid-cols-4 lg:grid-cols-8">
      {designStages.map((s, i) => {
        const current = s.key === stage;
        const side = s.key === "info" || s.key === "revision";
        const done = !current && i < index && (!side || visited.has(s.key));
        const skipped = !current && i < index && side && !visited.has(s.key);
        return (
          <li
            key={s.key}
            aria-current={current ? "step" : undefined}
            className={`flex items-start gap-2 border-t-2 pt-2.5 text-xs leading-5 ${
              current ? "border-gold font-bold text-charcoal" : done ? "border-charcoal text-charcoal" : skipped ? "border-charcoal/10 text-gray" : "border-charcoal/10 text-muted"
            }`}
          >
            <span
              aria-hidden
              className={`mt-0.5 flex size-4 shrink-0 items-center justify-center text-[10px] tabular-nums ${current ? "bg-gold text-charcoal" : done ? "bg-charcoal text-white" : "border border-charcoal/20"}`}
            >
              {done ? <Check className="size-3" strokeWidth={3} /> : i + 1}
            </span>
            <span>
              {s.label}
              {current && <span className="sr-only"> (المرحلة الحالية)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
