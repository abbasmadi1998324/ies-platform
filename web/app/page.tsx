import Link from "next/link";
import { Suspense } from "react";
import { HomeCategories, HomeFaq, HomeFeatured, HomeHero, HomeStatic } from "@/components/home/MarketHome";

/** الصفحة الرئيسية لسوق الخدمات الهندسية. الصفحة السابقة محفوظة في /legacy/home */
export default function Home() {
  return (
    <>
      <HomeHero />
      <section className="mx-auto max-w-7xl px-6 py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-2xl font-bold text-charcoal md:text-3xl">أقسام الخدمات</h2>
          <Link href="/services" className="text-sm text-muted hover:text-charcoal">كل الخدمات</Link>
        </div>
        <div className="mt-8">
          <Suspense fallback={<div className="h-64 animate-pulse bg-sand" />}>
            <HomeCategories />
          </Suspense>
        </div>
      </section>
      <Suspense fallback={null}>
        <HomeFeatured />
      </Suspense>
      <HomeStatic />
      <HomeFaq />
    </>
  );
}
