import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import { CategoryIcon } from "@/components/market/bits";
import { getCategory, listCategories } from "@/lib/market/catalog";

export const metadata: Metadata = {
  title: "جميع الخدمات الهندسية",
  description: "التصميم المعماري والإنشائي والداخلي، الكهرباء والصحيات والتكييف، البنية التحتية، مراجعة المخططات، الاستشارات، حصر الكميات، الإشراف، والمقاولات في العراق.",
  alternates: { canonical: "/services" },
};

export default function ServicesPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الخدمات" }]}
        title="جميع الخدمات الهندسية"
        description="اختر القسم ثم الخدمة المطلوبة. مقدمو الخدمة مهندسون مستقلون ومكاتب وشركات هندسية، ولكل خدمة نطاق ومخرجات يحددها العرض والاتفاق."
      />
      <div className="mx-auto max-w-7xl px-6 py-12">
        <Suspense fallback={<div className="h-96 animate-pulse bg-sand" />}>
          <Catalog />
        </Suspense>
      </div>
    </>
  );
}

async function Catalog() {
  const cats = await listCategories();
  const details = await Promise.all(cats.map((c) => getCategory(c.slug)));
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {cats.map((c, i) => {
        const list = details[i]?.services ?? [];
        return (
          <section key={c.id} className="flex flex-col border border-charcoal/10 bg-white" aria-labelledby={`cat-${c.slug}`}>
            <Link href={`/services/${c.slug}`} className="group flex items-start gap-4 border-b border-charcoal/10 p-6 hover:bg-sand/50">
              <span className="flex size-12 shrink-0 items-center justify-center bg-charcoal text-gold">
                <CategoryIcon name={c.icon} />
              </span>
              <span>
                <span id={`cat-${c.slug}`} className="block text-lg font-bold text-charcoal group-hover:text-gold">
                  {c.name}
                </span>
                <span className="mt-1 block text-sm leading-7 text-muted">{c.description}</span>
              </span>
            </Link>
            <ul className="grid gap-x-4 p-6 text-sm sm:grid-cols-2">
              {list.slice(0, 8).map((s) => (
                <li key={s.id}>
                  <Link href={`/services/${c.slug}/${s.slug}`} className="block py-1.5 text-charcoal hover:text-gold">
                    {s.name}
                  </Link>
                </li>
              ))}
            </ul>
            <Link href={`/services/${c.slug}`} className="mt-auto border-t border-charcoal/10 px-6 py-3 text-sm font-semibold text-charcoal hover:text-gold">
              {list.length > 8 ? `كل خدمات القسم (${list.length})` : "تفاصيل القسم"}
            </Link>
          </section>
        );
      })}
    </div>
  );
}
