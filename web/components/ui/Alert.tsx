import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { ReactNode } from "react";

const tones = {
  info: ["border-info/20 bg-info-soft text-info", Info],
  ok: ["border-ok/20 bg-ok-soft text-ok", CheckCircle2],
  warn: ["border-warn/20 bg-warn-soft text-warn", AlertTriangle],
  danger: ["border-danger/20 bg-danger-soft text-danger", XCircle],
} as const;

/** تنبيه موحّد: خلفية هادئة وأيقونة وعنوان ونص */
export default function Alert({ tone = "info", title, children, className = "" }: { tone?: keyof typeof tones; title?: ReactNode; children?: ReactNode; className?: string }) {
  const [cls, Icon] = tones[tone];
  return (
    <div role={tone === "danger" ? "alert" : "note"} className={`flex gap-3 rounded-lg border px-4 py-3.5 ${cls} ${className}`}>
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 text-sm leading-7">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="text-ink/85">{children}</div>}
      </div>
    </div>
  );
}
