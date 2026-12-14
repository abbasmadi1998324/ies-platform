import Link from "next/link";
import { brand } from "@/lib/brand";

/**
 * شعار IES — دليل الهوية v1.0.
 * الرمز (IES بشبكة مربعة مع الشريط الذهبي) مأخوذ من الملفات الأصلية في public/brand/logo دون إعادة رسم.
 * الاسم العربي والإنجليزي نص حي بخط IBM Plex Sans Arabic SemiBold / IBM Plex Sans، بنفس ترتيب ملف
 * IES_bilingual_*_editable-text.svg (الرمز ← فاصل ذهبي رفيع ← الاسم العربي ← الاسم الإنجليزي بأحرف كبيرة)،
 * لأن ملفات المسارات الجاهزة مكتوب اسمها العربي بخط بديل (ملاحظة README الحزمة).
 * الحد الأدنى: الرمز 20px، الشعار الرئيسي 32px.
 */

type Tone = "light" | "dark";

/** الرمز وحده من الملف الأصلي (ملون على الفاتح، معكوس على الحبر) */
export function LogoMark({ tone = "light", className = "h-8" }: { tone?: Tone; className?: string }) {
  const src = tone === "dark" ? "/brand/logo/IES_mark_reverse.svg" : "/brand/logo/IES_mark_color.svg";
  // eslint-disable-next-line @next/next/no-img-element -- ملف SVG ثابت صغير، لا حاجة لمعالجة next/image
  return <img src={src} alt="" aria-hidden width={564} height={408} className={`w-auto shrink-0 ${className}`} />;
}

export default function Logo({
  tone = "light",
  latin = "always",
  nameClass = "",
  latinClass = "",
}: {
  tone?: Tone;
  /** wide: السطر الإنجليزي على الشاشات العريضة فقط (الشريط العلوي) */
  latin?: "always" | "wide" | "never";
  nameClass?: string;
  latinClass?: string;
}) {
  const dark = tone === "dark";
  const latinVis = latin === "never" ? "hidden" : latin === "wide" ? "hidden 2xl:block" : "block max-[400px]:hidden";

  return (
    <Link href="/" className="group flex items-center gap-3" aria-label={`${brand.short} — ${brand.name} — الصفحة الرئيسية`}>
      <LogoMark tone={tone} className="h-9" />
      <span aria-hidden className="h-8 w-[1.6px] bg-ies-gold" />
      <span className="min-w-0">
        <span className={`block whitespace-nowrap text-[14px] font-semibold leading-tight sm:text-[15px] ${dark ? "text-white" : "text-ies-ink"} ${nameClass}`}>{brand.name}</span>
        <span
          dir="ltr"
          lang="en"
          className={`mt-1 whitespace-nowrap text-[9.5px] font-medium uppercase tracking-[0.18em] ${latinVis} ${dark ? "text-ies-gray400" : "text-ies-gray600"} ${latinClass}`}
        >
          {brand.latinName}
        </span>
      </span>
    </Link>
  );
}
