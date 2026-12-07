import Link from "next/link";
import { brand } from "@/lib/brand";

export default function Logo({ tone = "light" }: { tone?: "light" | "dark" }) {
  const dark = tone === "dark";

  return (
    <Link href="/" className="flex items-center gap-3" aria-label={`${brand.name} — الصفحة الرئيسية`}>
      <div
        className={`relative flex size-11 items-center justify-center rounded-sm text-xl font-bold ${
          dark ? "border border-gold/60 text-gold" : "bg-charcoal text-gold"
        }`}
      >
        {brand.mark}
        <span aria-hidden className="absolute -bottom-1 -end-1 size-2.5 bg-gold" />
      </div>
      <div>
        <div className={`text-base font-bold leading-tight ${dark ? "text-white" : "text-charcoal"}`}>{brand.name}</div>
        <div className={`mt-0.5 text-[10px] tracking-[0.2em] ${dark ? "text-beige" : "text-gray"}`} dir="ltr">
          {brand.latin}
        </div>
      </div>
    </Link>
  );
}
