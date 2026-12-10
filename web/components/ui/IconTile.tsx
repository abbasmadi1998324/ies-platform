import type { LucideIcon } from "lucide-react";

/** مربع أيقونة بأسلوب المنصة: أيقونة ذهبية على مربع فحمي، أو بدائل فاتحة */
const tones = {
  dark: "bg-charcoal text-gold",
  light: "bg-sand text-charcoal",
  gold: "bg-gold text-charcoal",
  muted: "border border-dashed border-charcoal/25 bg-surface-2 text-muted",
  outline: "border border-gold/40 text-gold",
} as const;
const sizes = { sm: ["size-9", "size-4"], md: ["size-11", "size-5"], lg: ["size-14", "size-6"] } as const;

export default function IconTile({ icon: Icon, tone = "dark", size = "md", className = "" }: { icon: LucideIcon; tone?: keyof typeof tones; size?: keyof typeof sizes; className?: string }) {
  const [box, glyph] = sizes[size];
  return (
    <span aria-hidden className={`relative flex shrink-0 items-center justify-center rounded-sm ${box} ${tones[tone]} ${className}`}>
      <Icon className={glyph} strokeWidth={1.75} />
    </span>
  );
}
