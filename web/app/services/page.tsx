import type { Metadata } from "next";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import ServiceFinder, { type FinderCategory } from "@/components/services/ServiceFinder";
import { getCategory, listCategories } from "@/lib/market/catalog";

export const metadata: Metadata = {
  title: "الخدمات الهندسية",
  description: "طلب تصميم (خارطة، واجهة، سيت كامل، داخلي، إنشائي، كهربائي، صحي)، مراجعة التصميم، والاستشارات الهندسية في العراق.",
  alternates: { canonical: "/services" },
};

export default function ServicesPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الخدمات" }]}
        title="الخدمات الهندسية"
        description="ثلاثة أقسام: طلب تصميم، مراجعة التصميم، الاستشارات الهندسية. ينفذها مهندسون ومكاتب وشركات هندسية، ولكل خدمة نطاق ومخرجات يحددها العرض والاتفاق. حصر الكميات والعقود أدوات تعملها المنصة تلقائياً من قسم الأدوات الهندسية."
      />
      <div className="mx-auto max-w-7xl px-6 pb-16">
        <Suspense fallback={<div className="mt-8 h-96 animate-pulse bg-sand" />}>
          <Catalog />
        </Suspense>
      </div>
    </>
  );
}

async function Catalog() {
  const cats = await listCategories();
  const details = await Promise.all(cats.map((c) => getCategory(c.slug)));
  const categories: FinderCategory[] = cats.map((c, i) => ({
    id: c.id,
    slug: c.slug,
    name: c.name,
    description: c.description,
    icon: c.icon,
    services: (details[i]?.services ?? []).map((s) => ({ id: s.id, slug: s.slug, name: s.name, description: s.description, deliveryModes: s.deliveryModes })),
  }));
  return <ServiceFinder categories={categories} />;
}
