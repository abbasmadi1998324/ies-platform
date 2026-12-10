import Link from "next/link";
import { brand } from "@/lib/brand";

/**
 * الشعار: IES هو الاسم البصري الأساسي (داخل المربع)، والاسم العربي بجانبه،
 * والاسم الإنجليزي الكامل سطراً ثانياً. latin="wide": السطر الإنجليزي على الشاشات العريضة فقط (الشريط العلوي)
 */
export default function Logo({ tone = "light", latin = "always" }: { tone?: "light" | "dark"; latin?: "always" | "wide" }) {
  const dark = tone === "dark";

  return (
    <Link href="/" className="flex items-center gap-3" aria-label={`${brand.short} — ${brand.name} — الصفحة الرئيسية`}>
      <div
        dir="ltr"
        className={`relative flex h-11 min-w-11 items-center justify-center rounded-sm px-2 text-[15px] font-bold tracking-wide ${
          dark ? "border border-gold/60 text-gold" : "bg-charcoal text-gold"
        }`}
      >
        {brand.short}
        <span aria-hidden className="absolute -bottom-1 -end-1 size-2.5 bg-gold" />
      </div>
      <div>
        <div className={`whitespace-nowrap text-sm font-bold leading-tight sm:text-base ${dark ? "text-white" : "text-charcoal"}`}>{brand.name}</div>
        <div className={`mt-0.5 whitespace-nowrap text-[11px] tracking-[0.08em] ${latin === "wide" ? "hidden 2xl:block" : "max-[400px]:hidden"} ${dark ? "text-beige" : "text-gray"}`} dir="ltr">
          {brand.latinName}
        </div>
      </div>
    </Link>
  );
}
