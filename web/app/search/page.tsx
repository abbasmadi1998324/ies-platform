import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Search } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import { EmptyState, ProviderCard } from "@/components/market/bits";
import { searchServices } from "@/lib/market/catalog";
import { searchCompanies, searchEngineers } from "@/lib/market/providers";
import { companyCard, engineerCard } from "@/components/market/providerCards";
import { one, type SP } from "@/lib/market/params";

export const metadata: Metadata = { title: "البحث", robots: { index: false } };

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <>
      <PageHeader crumbs={[{ label: "الرئيسية", href: "/" }, { label: "البحث" }]} title="البحث في المنصة" description="ابحث في الخدمات والمهندسين والشركات." />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Suspense fallback={<div className="h-96 animate-pulse bg-sand" />}>
          <Results searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Results({ searchParams }: { searchParams: Promise<SP> }) {
  const q = one(await searchParams, "q");
  const [services, engineers, companies] = q ? await Promise.all([searchServices(q), searchEngineers({ q, limit: 12 }), searchCompanies({ q, limit: 12 })]) : [[], [], []];
  return (
    <div className="space-y-10">
      <form action="/search" method="get" role="search" className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">كلمة البحث</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={q} autoFocus placeholder="مثال: تصميم إنشائي، إشراف، حصر كميات، تكييف" className="w-full rounded-sm border border-line bg-white py-3 pr-11 pl-3 focus:border-ies-gold focus:ring-4 focus:ring-gold/15 focus:outline-none" />
        </label>
        <button type="submit" className="rounded-sm bg-ies-gold px-6 font-semibold text-ies-charcoal transition hover:bg-ies-gold600 hover:text-ies-charcoal">
          بحث
        </button>
      </form>
      {!q ? null : services.length + engineers.length + companies.length === 0 ? (
        <EmptyState title={`لا نتائج لـ «${q}»`}>
          جرّب كلمة أخرى أو <Link href="/services" className="text-gold-ink underline">تصفح أقسام الخدمات</Link>.
        </EmptyState>
      ) : (
        <>
          {services.length > 0 && (
            <section>
              <h2 className="mb-4 text-lg font-semibold text-primary">الخدمات ({services.length})</h2>
              <ul className="grid gap-px overflow-hidden rounded-lg border border-line bg-line shadow-xs sm:grid-cols-2 lg:grid-cols-3">
                {services.map((s) => (
                  <li key={s.slug} className="bg-white">
                    <Link href={`/services/${s.category}/${s.slug}`} className="block p-4 hover:bg-sand/50">
                      <span className="block font-semibold text-charcoal">{s.name}</span>
                      <span className="text-xs text-muted">{s.categoryName}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {engineers.length + companies.length > 0 && (
            <section>
              <h2 className="mb-4 text-lg font-semibold text-primary">مقدمو الخدمة ({engineers.length + companies.length})</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {engineers.map((e) => (
                  <ProviderCard key={e.slug} p={engineerCard(e)} />
                ))}
                {companies.map((c) => (
                  <ProviderCard key={c.slug} p={companyCard(c)} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
