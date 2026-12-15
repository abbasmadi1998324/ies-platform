import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

/**
 * عنوان قسم موحّد (الهوية الرسمية): في الوسط، وتحته خط بيج 64×3px، ثم وصف اختياري ورابط اختياري.
 * tone="dark" للأقسام الزرقاء (.on-deep / .on-gradient): نص أبيض والخط بيج فاتح تلقائياً.
 */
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
    <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
      {eyebrow && <p className={`mb-2 text-sm font-semibold ${dark ? "text-accent" : "text-accent-text"}`}>{eyebrow}</p>}
      <h2 id={id} className={`text-h2-m md:text-h2 ${dark ? "text-on-deep" : "text-heading"}`}>
        {title}
      </h2>
      <span aria-hidden className="ies-line mt-4 animate-ies-draw" />
      {description && <div className={`mt-4 text-base leading-8 ${dark ? "text-on-deep-muted" : "text-muted"}`}>{description}</div>}
      {link && (
        <Link
          href={link.href}
          className={`group mt-3 inline-flex shrink-0 items-center gap-2 text-sm font-semibold underline-offset-4 hover:underline ${dark ? "text-on-deep" : "text-primary"}`}
        >
          {link.label}
          <ArrowLeft aria-hidden className="size-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180" />
        </Link>
      )}
    </div>
  );
}
