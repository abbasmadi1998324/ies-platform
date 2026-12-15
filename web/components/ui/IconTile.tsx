import type { LucideIcon } from "lucide-react";

/** مربع أيقونة: مربع أزرق فاتح #EEF4FB بأيقونة زرقاء #1D4E89 (الافتراضي)، أو بدائل. خط الأيقونة 1.6px */
const tones = {
  dark: "bg-heading text-white",
  soft: "bg-sky text-primary",
  light: "bg-page text-primary",
  gold: "bg-deep text-accent",
  muted: "border border-dashed border-line bg-surface-2 text-muted",
  outline: "border border-accent/60 text-accent-text",
} as const;
const sizes = { sm: ["size-9", "size-4"], md: ["size-11", "size-5"], lg: ["size-14", "size-6"] } as const;

export default function IconTile({ icon: Icon, tone = "soft", size = "md", className = "" }: { icon: LucideIcon; tone?: keyof typeof tones; size?: keyof typeof sizes; className?: string }) {
  const [box, glyph] = sizes[size];
  return (
    <span aria-hidden className={`relative flex shrink-0 items-center justify-center rounded-lg ${box} ${tones[tone]} ${className}`}>
      <Icon className={glyph} strokeWidth={1.6} />
    </span>
  );
}
