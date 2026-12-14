import { ShieldCheck } from "lucide-react";
import { ACCURACY, accuracyLabel, type AccuracyClass } from "@/lib/tools/shared/accuracy";

/** شارة الدقة — تظهر على كل نتيجة أداة (سياسة الدقة في المواصفة). الشرح متاح بالضغط دون أن يغطي النتيجة */
export default function AccuracyBadge({ cls, pricesDate }: { cls: AccuracyClass; pricesDate?: string | null }) {
  return (
    <details className="group inline-block max-w-full text-sm" data-testid="accuracy-badge" data-class={cls}>
      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded-full border border-ies-gold/40 bg-ies-gold100 px-3 font-semibold text-ies-gold700 [&::-webkit-details-marker]:hidden">
        <ShieldCheck aria-hidden className="size-4" />
        {accuracyLabel(cls, pricesDate)}
      </summary>
      <p className="mt-2 max-w-prose rounded-sm border border-line bg-white p-3 leading-7 text-muted">{ACCURACY[cls].detail}</p>
    </details>
  );
}
