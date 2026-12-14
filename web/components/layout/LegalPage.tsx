import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import PageHeader from "@/components/ui/PageHeader";

const textOf = (n: ReactNode): string => (typeof n === "string" || typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(textOf).join("") : "");

/** صفحة نص قانوني: فهرس جانبي مأخوذ من عناوين h2 نفسها، ونص بعرض قراءة مريح. المحتوى كما هو دون تغيير */
export default function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  const toc: { id: string; label: string }[] = [];
  const content = Children.toArray(children).map((el) => {
    if (isValidElement(el) && el.type === "h2") {
      const h = el as ReactElement<{ children?: ReactNode; id?: string; className?: string }>;
      const id = `sec-${toc.length + 1}`;
      toc.push({ id, label: textOf(h.props.children) });
      return cloneElement(h, { id, className: "scroll-mt-28" });
    }
    return el;
  });

  return (
    <>
      <PageHeader title={title} description={`آخر تحديث: ${updated}`} crumbs={[{ label: "الرئيسية", href: "/" }, { label: title }]} />
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 sm:px-6 md:py-12 grid-cols-[minmax(0,1fr)] lg:grid-cols-[240px_minmax(0,1fr)]">
        {toc.length > 1 && (
          <nav aria-label="محتويات الصفحة" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
            <p className="text-xs font-semibold text-muted">المحتويات</p>
            <ol className="mt-3 flex gap-2 overflow-x-auto pb-1 text-sm lg:flex-col lg:gap-0.5 lg:overflow-visible lg:border-s lg:border-line">
              {toc.map((t) => (
                <li key={t.id} className="shrink-0">
                  <a
                    href={`#${t.id}`}
                    className="block whitespace-nowrap rounded-full border border-line bg-white px-3 py-1.5 text-muted transition-colors hover:text-charcoal lg:-ms-px lg:whitespace-normal lg:rounded-none lg:border-0 lg:border-s-2 lg:border-transparent lg:bg-transparent lg:py-1.5 lg:ps-4 lg:hover:border-olive"
                  >
                    {t.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        )}
        <article className="ies-card px-6 py-8 text-[15px] leading-8 text-charcoal sm:px-10 sm:py-10 [&_h2]:mb-3 [&_h2]:mt-10 [&_h2]:text-lg [&_h2]:font-bold [&_h2:first-child]:mt-0 [&_li]:ms-5 [&_li]:list-disc [&_li]:marker:text-olive [&_p]:mb-4 [&_ul]:mb-4 [&_ul]:space-y-1">
          {content}
        </article>
      </div>
    </>
  );
}
