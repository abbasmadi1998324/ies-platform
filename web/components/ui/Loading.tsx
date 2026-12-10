import { Loader2 } from "lucide-react";

export default function Loading({ label = "جارٍ التحميل…" }: { label?: string }) {
  return (
    <div className="flex min-h-[40vh] items-center justify-center gap-3 text-sm text-muted" role="status">
      <Loader2 aria-hidden className="size-5 animate-spin text-gold-ink" />
      {label}
    </div>
  );
}
