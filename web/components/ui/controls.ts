/** أصناف موحّدة لعناصر الإدخال والأزرار — لضمان تناسق الواجهة */

export const inputClass = (error?: boolean) =>
  `w-full rounded-sm border bg-white px-3.5 py-2.5 text-sm text-charcoal placeholder:text-gray/70 transition-colors focus:outline-none focus:ring-2 focus:ring-gold/30 disabled:bg-sand disabled:text-muted ${
    error ? "border-danger focus:border-danger" : "border-charcoal/15 focus:border-gold"
  }`;

export const labelClass = "mb-1.5 block text-sm font-medium text-charcoal";

export const btn = {
  primary:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm bg-gold px-5 py-2.5 text-sm font-semibold text-charcoal transition-colors hover:bg-charcoal hover:text-white disabled:cursor-not-allowed disabled:opacity-60",
  dark: "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm bg-charcoal px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-gold hover:text-charcoal disabled:cursor-not-allowed disabled:opacity-60",
  outline:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm border border-charcoal/20 bg-white px-5 py-2.5 text-sm font-semibold text-charcoal transition-colors hover:border-charcoal disabled:cursor-not-allowed disabled:opacity-60",
  ghost: "inline-flex min-h-10 items-center justify-center gap-2 rounded-sm px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-charcoal disabled:opacity-60",
  danger:
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm border border-danger/40 bg-white px-5 py-2.5 text-sm font-semibold text-danger transition-colors hover:bg-danger hover:text-white disabled:opacity-60",
};

export const card = "border border-charcoal/10 bg-white";
