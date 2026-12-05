import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

type Crumb = { label: string; href?: string };

export default function PageHeader({
  title,
  description,
  crumbs,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  crumbs?: Crumb[];
  actions?: ReactNode;
}) {
  return (
    <section className="blueprint-grid border-b border-charcoal/10">
      <div className="mx-auto max-w-7xl px-6 pb-10 pt-8">
        {crumbs && (
          <nav aria-label="مسار التنقل" className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1.5">
                {i > 0 && <ChevronLeft aria-hidden className="size-3.5 ltr:rotate-180" />}
                {c.href ? (
                  <Link href={c.href} className="hover:text-charcoal">
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="text-charcoal">
                    {c.label}
                  </span>
                )}
              </span>
            ))}
          </nav>
        )}
        <div className="mt-6 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="max-w-3xl">
            <h1 className="text-2xl font-bold leading-snug text-charcoal md:text-3xl">{title}</h1>
            {description && <div className="mt-3 text-sm leading-7 text-muted">{description}</div>}
          </div>
          {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
        </div>
      </div>
    </section>
  );
}
