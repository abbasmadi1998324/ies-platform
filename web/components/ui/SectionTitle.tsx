import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

/** عنوان قسم داخل الصفحات: «الخط المتكامل» الذهبي، سطر تمهيدي، عنوان (600)، وصف، ورابط اختياري */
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
        <span aria-hidden className="ies-line animate-ies-draw" />
        {eyebrow && <p className={`mt-4 text-sm font-medium ${dark ? "text-ies-gold" : "text-ies-gold700"}`}>{eyebrow}</p>}
        <h2 id={id} className={`${eyebrow ? "mt-2" : "mt-4"} text-h3-m md:text-h2 ${dark ? "text-white" : "text-ies-ink"}`}>
          {title}
        </h2>
        {description && <div className={`mt-3 text-base leading-8 ${dark ? "text-white/70" : "text-muted"}`}>{description}</div>}
      </div>
      {link && (
        <Link
          href={link.href}
          className={`group inline-flex shrink-0 items-center gap-2 text-sm font-semibold ${dark ? "text-white hover:text-ies-gold" : "text-ies-steel hover:text-ies-ink"}`}
        >
          {link.label}
          <ArrowLeft aria-hidden className="size-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180" />
        </Link>
      )}
    </div>
  );
}
