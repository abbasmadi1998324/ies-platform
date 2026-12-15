/**
 * أصناف موحّدة لعناصر الإدخال والأزرار — الهوية الرسمية (ثيم واحد).
 * الأزرار: ارتفاع 44px (min-h-11) وزوايا 6px. الرئيسي أزرق ملكي #1D4E89 بنص أبيض، الثانوي إطار ونص كحلي،
 * وزر البيج (#D9C3A0 بنص كحلي) على الخلفيات الزرقاء فقط.
 * الحقول: حدود #8C8579 وزوايا 6px. التركيز: حلقة 2px زرقاء (بيجية داخل الخلفيات الزرقاء — globals.css).
 */

export const inputClass = (error?: boolean) =>
  `w-full rounded-field border bg-card px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/80 transition-[border-color,box-shadow] duration-200 focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:border-line disabled:bg-surface disabled:text-muted ${
    error ? "border-danger focus:border-danger focus:ring-danger" : "border-field hover:border-heading/70 focus:border-primary focus:ring-primary"
  }`;

export const labelClass = "mb-1.5 block text-sm font-semibold text-heading";

const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-btn px-5 py-2.5 text-sm font-semibold transition-[background-color,border-color,color] duration-200 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";

export const btn = {
  /** الإجراء الأساسي (حفظ/إرسال/متابعة): أزرق ملكي بنص أبيض */
  primary: `${base} bg-primary text-white hover:bg-primary-strong hover:text-white`,
  /** ثانوي: إطار كحلي ونص كحلي */
  secondary: `${base} border border-heading bg-transparent text-heading hover:bg-heading hover:text-white`,
  /** بيج فاتح بنص كحلي: على الخلفيات الزرقاء فقط (شريط القائمة، التدرج، الأقسام الكحلية) */
  gold: `${base} bg-beige-light text-heading hover:bg-accent-hover hover:text-heading`,
  /** مرادف الأساسي (للتوافق مع الاستعمالات السابقة في اللوحات) */
  dark: `${base} bg-primary text-white hover:bg-primary-strong hover:text-white`,
  /** محدد خفيف (إلغاء/رجوع) */
  outline: `${base} border border-ies-line-strong bg-card text-heading hover:border-heading/60 hover:bg-surface`,
  /** نصي */
  ghost:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-btn px-3 py-2 text-sm font-medium text-muted transition-colors duration-200 hover:bg-surface hover:text-heading disabled:opacity-50",
  /** خطر */
  danger: `${base} border border-danger/40 bg-card text-danger hover:bg-danger hover:text-white`,
  /** زر أيقونة مربع */
  icon: "inline-flex size-11 shrink-0 items-center justify-center rounded-btn border border-line bg-card text-heading transition-colors duration-200 hover:border-ies-line-strong hover:bg-surface disabled:opacity-50",
  /** على الخلفيات الزرقاء: ثانوي بإطار فاتح */
  onDeep: `${base} border border-on-deep/40 text-on-deep hover:border-on-deep hover:bg-on-deep/10`,
};

/** سطح البطاقة الموحّد */
export const card = "ies-card";

/**
 * شارة تصفية/اختيار موحّدة (فلاتر الحالات، التقييم، الأقسام):
 * المحدد بخلفية زرقاء فاتحة وحد أزرق ملكي ونص كحلي، وغير المحدد بحد خفيف.
 */
export const chip = (on: boolean, shape: "pill" | "box" = "box") =>
  `inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap border px-3.5 text-sm transition-colors ${shape === "pill" ? "rounded-full" : "rounded-sm"} ${
    on ? "border-primary bg-tint font-semibold text-heading" : "border-line bg-card text-ink hover:border-ies-line-strong hover:bg-surface hover:text-heading"
  }`;
