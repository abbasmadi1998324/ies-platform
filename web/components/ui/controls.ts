/**
 * أصناف موحّدة لعناصر الإدخال والأزرار — نظام التصميم IES (دليل الهوية v1.0)
 * كل الأزرار: ارتفاع 44px (min-h-11)، زوايا 10px، انتقال لوني هادئ، حالات Hover وFocus وDisabled موحّدة.
 * الألوان من رموز globals.css فقط (ies-* والأسماء الدلالية). الزر الذهبي نصه فحمي دائماً.
 */

export const inputClass = (error?: boolean) =>
  `w-full rounded-sm border bg-white px-3.5 py-2.5 text-sm text-ink shadow-xs placeholder:text-gray transition-[border-color,box-shadow] duration-200 focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:border-line disabled:bg-surface disabled:text-muted ${
    error ? "border-danger focus:border-danger focus:ring-danger/15" : "border-line hover:border-secondary/45 focus:border-secondary focus:ring-secondary/15"
  }`;

export const labelClass = "mb-1.5 block text-sm font-semibold text-ink";

const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm px-5 py-2.5 text-sm font-semibold transition-[background-color,border-color,color,box-shadow] duration-200 focus-visible:ring-4 focus-visible:ring-secondary/20 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none aria-disabled:pointer-events-none aria-disabled:opacity-50";

export const btn = {
  /** الإجراء الأساسي (حفظ/إرسال/متابعة): ذهبي IES بنص فحمي #222222 */
  primary: `${base} bg-ies-gold text-ies-charcoal hover:bg-ies-gold600`,
  /** ثانوي: عاجي بنص حبري */
  secondary: `${base} border border-line bg-ies-ivory text-ies-ink hover:border-ies-line-strong hover:bg-ies-gold50`,
  /** داكن: فحمي بنص أبيض (الزر الثانوي في الدليل) */
  dark: `${base} bg-ies-charcoal text-white hover:bg-ies-ink`,
  /** محدد (إلغاء/رجوع): أبيض بحد خفيف */
  outline: `${base} border border-ies-line-strong bg-white text-ies-ink hover:border-ies-gray400 hover:bg-ies-paper`,
  /** نصي */
  ghost:
    "inline-flex min-h-10 items-center justify-center gap-2 rounded-sm px-3 py-2 text-sm font-medium text-muted transition-colors duration-200 hover:bg-ies-paper hover:text-ies-ink disabled:opacity-50",
  /** خطر */
  danger: `${base} border border-danger/35 bg-white text-danger hover:bg-danger hover:text-white`,
  /** زر أيقونة مربع */
  icon: "inline-flex size-11 shrink-0 items-center justify-center rounded-sm border border-line bg-white text-ies-ink transition-colors duration-200 hover:border-ies-line-strong hover:bg-ies-paper disabled:opacity-50",
};

/** سطح البطاقة الموحّد */
export const card = "ies-card";

/**
 * شارة تصفية/اختيار موحّدة (فلاتر الحالات، التقييم، الأقسام):
 * المحدد بصبغة ذهبية وحد ذهبي ونص حبري، وغير المحدد أبيض بحد خفيف.
 */
export const chip = (on: boolean, shape: "pill" | "box" = "box") =>
  `inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap border px-3.5 text-sm transition-colors ${shape === "pill" ? "rounded-full" : "rounded-sm"} ${
    on ? "border-ies-gold bg-ies-gold100 font-semibold text-ies-ink" : "border-line bg-white text-ink/85 hover:border-ies-line-strong hover:bg-ies-paper hover:text-ies-ink"
  }`;
