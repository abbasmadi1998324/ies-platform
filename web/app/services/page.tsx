import type { Metadata } from "next";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import ServiceFinder, { type FinderCategory } from "@/components/services/ServiceFinder";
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
