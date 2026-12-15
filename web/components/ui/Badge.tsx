import type { ReactNode } from "react";

/** شارة نصية موحّدة. اللون لا يحمل المعنى وحده: النص دائماً ظاهر */
export type BadgeTone = "neutral" | "gold" | "blue" | "info" | "ok" | "warn" | "danger" | "soon" | "dark";

const tones: Record<BadgeTone, string> = {
  neutral: "border-line bg-card text-muted",
  /** بيجية: «مجاني» — #F5EFE6 بنص #7A6240 */
  gold: "border-join-line bg-beige-soft text-accent-text",
  /** زرقاء: «موثّق» — #EEF4FB بنص #1D4E89 */
  blue: "border-primary/15 bg-sky text-primary",
  info: "border-info/20 bg-info-soft text-info",
  ok: "border-ok/20 bg-ok-soft text-ok",
  warn: "border-warn/20 bg-warn-soft text-warn",
  danger: "border-danger/20 bg-danger-soft text-danger",
  soon: "border-dashed border-gray/40 bg-surface-2 text-muted",
  dark: "border-heading bg-heading text-white",
};

export default function Badge({ children, tone = "neutral", dot = false, className = "" }: { children: ReactNode; tone?: BadgeTone; dot?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5 ${tones[tone]} ${className}`}>
      {dot && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/** شارة «قريباً» للأقسام غير المطلقة — لا تُعرض أي ميزة غير موجودة على أنها متاحة */
export function SoonBadge({ className = "" }: { className?: string }) {
  return (
    <Badge tone="soon" className={className}>
      قريباً
    </Badge>
  );
}
