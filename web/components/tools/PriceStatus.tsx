import Badge, { type BadgeTone } from "@/components/ui/Badge";
import { PRICE_STATUS_AR, type PriceStatus } from "@/lib/tools/prices/engine";

const TONE: Record<PriceStatus, BadgeTone> = { verified: "ok", indicative: "info", stale: "warn", missing: "soon" };

/** حالة سعر المادة: موثّق / استرشادي / قديم / قيد التحديث (النص ظاهر دائماً، اللون مساعد فقط) */
export default function PriceStatusBadge({ status }: { status: PriceStatus }) {
  return (
    <Badge tone={TONE[status]} dot>
      {PRICE_STATUS_AR[status]}
    </Badge>
  );
}
