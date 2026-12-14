import type { RequestStatus } from "@/lib/db/schema";
import { statusLabels, statusTone } from "@/lib/requests/status";

const tones = {
  neutral: "border-line bg-white text-muted",
  action: "border-ies-gold/40 bg-ies-gold100 text-ies-gold700",
  progress: "border-info/20 bg-info-soft text-info",
  done: "border-ok/20 bg-ok-soft text-ok",
  danger: "border-danger/20 bg-danger-soft text-danger",
};

export default function StatusBadge({ status }: { status: RequestStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium ${tones[statusTone[status]]}`}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {statusLabels[status]}
    </span>
  );
}
