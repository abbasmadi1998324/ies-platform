import type { RequestStatus } from "@/lib/db/schema";
import { statusLabels, statusTone } from "@/lib/requests/status";

const tones = {
  neutral: "border-charcoal/15 bg-white text-muted",
  action: "border-gold bg-gold/15 text-charcoal",
  progress: "border-charcoal/15 bg-sand text-charcoal",
  done: "border-charcoal bg-charcoal text-white",
  danger: "border-danger/30 bg-danger/5 text-danger",
};

export default function StatusBadge({ status }: { status: RequestStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap border px-2.5 py-1 text-xs font-medium ${tones[statusTone[status]]}`}>
      {statusTone[status] === "action" && <span aria-hidden className="size-1.5 bg-gold" />}
      {statusLabels[status]}
    </span>
  );
}
