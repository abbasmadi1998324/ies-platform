/**
 * أيقونات IES الرسمية (دليل الهوية v1.0 — 05-Icons): شبكة 24، خط 1.6px، نهايات butt وزوايا miter.
 * تُعرض من الملف public/ies-icons-sprite.svg وتأخذ لون النص (currentColor).
 * الأحجام المعتمدة: 16 · 20 · 24 · 32 · 40.
 */
export const IES_ICONS = [
  "home", "tools", "marketplace", "academy", "careers", "digital", "business", "boq",
  "contract", "review", "design", "engineer", "company", "calculator", "upload", "search",
  "user", "verified", "report", "calendar", "location", "consult", "projects", "premium",
] as const;

export type IesIconName = (typeof IES_ICONS)[number];

export default function IesIcon({
  name,
  size = 24,
  className = "",
  label,
}: {
  name: IesIconName;
  size?: 16 | 20 | 24 | 32 | 40;
  className?: string;
  /** نص بديل عند استعمال الأيقونة وحدها بلا نص بجانبها */
  label?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <use href={`/ies-icons-sprite.svg#ies-${name}`} />
    </svg>
  );
}
