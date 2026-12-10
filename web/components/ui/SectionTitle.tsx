import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

/** عنوان قسم داخل الصفحات: سطر تمهيدي بخط ذهبي، عنوان، وصف، ورابط اختياري */
export default function SectionTitle({
  eyebrow,
  title,
  description,
  link,
  tone = "light",
  id,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  link?: { href: string; label: string };
  tone?: "light" | "dark";
  id?: string;
}) {
  const dark = tone === "dark";
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        {eyebrow && (
          <p className={`flex items-center gap-3 text-sm font-medium ${dark ? "text-beige" : "text-gold-ink"}`}>
            <span aria-hidden className="h-px w-8 bg-gold" />
            {eyebrow}
          </p>
        )}
        <h2 id={id} className={`mt-3 text-2xl font-bold leading-snug md:text-3xl ${dark ? "text-white" : "text-charcoal"}`}>
          {title}
        </h2>
        {description && <div className={`mt-3 text-base leading-8 ${dark ? "text-white/70" : "text-muted"}`}>{description}</div>}
      </div>
      {link && (
        <Link
          href={link.href}
          className={`group inline-flex shrink-0 items-center gap-2 text-sm font-semibold ${dark ? "text-white hover:text-gold" : "text-charcoal hover:text-gold-ink"}`}
        >
          {link.label}
          <ArrowLeft aria-hidden className="size-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180" />
        </Link>
      )}
    </div>
  );
}
