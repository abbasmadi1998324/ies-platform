import type { ReactNode } from "react";

/** شارة نصية موحّدة. اللون لا يحمل المعنى وحده: النص دائماً ظاهر */
export type BadgeTone = "neutral" | "gold" | "info" | "ok" | "warn" | "danger" | "soon" | "dark";

const tones: Record<BadgeTone, string> = {
  neutral: "border-charcoal/15 bg-white text-muted",
  gold: "border-gold/50 bg-gold-soft text-gold-ink-strong",
  info: "border-info/25 bg-info-soft text-info",
  ok: "border-ok/25 bg-ok-soft text-ok",
  warn: "border-warn/25 bg-warn-soft text-warn",
  danger: "border-danger/25 bg-danger/5 text-danger",
  soon: "border-dashed border-charcoal/25 bg-surface-2 text-muted",
  dark: "border-charcoal bg-charcoal text-white",
};

export default function Badge({ children, tone = "neutral", dot = false, className = "" }: { children: ReactNode; tone?: BadgeTone; dot?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap border px-2 py-0.5 text-xs font-medium leading-5 ${tones[tone]} ${className}`}>
      {dot && <span aria-hidden className="size-1.5 shrink-0 bg-current" />}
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
