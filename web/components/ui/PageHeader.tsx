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
    <section className="relative overflow-hidden border-b border-line bg-gradient-to-b from-ies-ivory to-page dash:bg-page dash:bg-none">
      <div aria-hidden className="blueprint-grid pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent)] dash:hidden" />
      <div className="relative mx-auto max-w-7xl px-5 pb-10 pt-7 sm:px-6 md:pb-12 dash:pb-6 dash:pt-5 md:dash:pb-7">
        {crumbs && (
          <nav aria-label="مسار التنقل" className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-muted">
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1.5">
                {i > 0 && <ChevronLeft aria-hidden className="size-3.5 ltr:rotate-180" />}
                {c.href ? (
                  <Link href={c.href} className="rounded-sm transition-colors hover:text-primary hover:underline underline-offset-4">
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="text-heading">
                    {c.label}
                  </span>
                )}
              </span>
            ))}
          </nav>
        )}
        <div className="mt-6 flex flex-col gap-5 md:flex-row md:items-end md:justify-between dash:mt-3 dash:gap-4">
          <div className="max-w-3xl">
            <span aria-hidden className="ies-line mb-4 animate-ies-draw dash:hidden" />
            <h1 className="text-h2-m text-heading md:text-h1 dash:text-[22px] dash:leading-snug md:dash:text-[28px]">{title}</h1>
            {description && <div className="mt-3 text-[15px] leading-8 text-muted dash:mt-1.5 dash:text-sm dash:leading-7">{description}</div>}
          </div>
          {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
        </div>
      </div>
    </section>
  );
}
