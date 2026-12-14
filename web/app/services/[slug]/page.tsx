import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import { CategoryIcon, Chip, MODE_LABELS } from "@/components/market/bits";
import RequestBox from "@/components/market/RequestBox";
import { getCategory, providerCountsFor } from "@/lib/market/catalog";
import { LEGACY_SERVICE_KEYS } from "@/lib/legacy/sections";

/** صفحة قسم خدمات. روابط الخدمات القديمة (/services/quantities...) تُحوَّل إلى صفحاتها المحفوظة تحت /legacy */

export async function generateMetadata({ params }: PageProps<"/services/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  if (LEGACY_SERVICE_KEYS[slug]) redirect(`/legacy/services/${slug}`);
  const data = await getCategory(slug);
  if (!data) notFound();
  return { title: data.category.name, description: data.category.description, alternates: { canonical: `/services/${slug}` } };
}

export default function CategoryPage({ params }: PageProps<"/services/[slug]">) {
  return (
    <Suspense fallback={<div className="h-[60vh] animate-pulse bg-sand" />}>
      <Category params={params} />
    </Suspense>
  );
}

async function Category({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (LEGACY_SERVICE_KEYS[slug]) redirect(`/legacy/services/${slug}`);
  const data = await getCategory(slug);
  if (!data) notFound();
  const { category, services } = data;
  const counts = await providerCountsFor(services.map((s) => s.id));
  const groups = new Map<string, typeof services>();
  for (const s of services) {
    const g = s.groupName ?? "";
    groups.set(g, [...(groups.get(g) ?? []), s]);
  }
  const notice = services.find((s) => s.notice)?.notice;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الخدمات", href: "/services" }, { label: category.name }]}
        title={
          <span className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-lg bg-primary text-khaki">
              <CategoryIcon name={category.icon} className="size-5" />
            </span>
            {category.name}
          </span>
        }
        description={category.description}
      />
      <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-6 md:py-12 lg:grid-cols-[1fr_320px]">
        <div className="space-y-10">
          {notice && (
            <p className="flex gap-2 border border-warn/30 bg-warn-soft p-4 text-sm leading-7 text-warn rounded-lg">
              <AlertTriangle aria-hidden className="mt-1 size-4 shrink-0" /> {notice}
            </p>
          )}
          {[...groups.entries()].map(([g, list]) => (
            <section key={g || "all"} aria-label={g || category.name}>
              {g && (
                <h2 className="mb-4 flex items-center gap-3 text-lg font-semibold text-primary">
                  <span aria-hidden className="h-5 w-1 rounded-full bg-olive" />
                  {g}
                </h2>
              )}
              <ul className="grid gap-3 sm:grid-cols-2">
                {list.map((s) => {
                  const n = counts.get(s.id) ?? 0;
                  return (
                    <li key={s.id}>
                      <Link
                        href={`/services/${category.slug}/${s.slug}`}
                        className="group flex h-full flex-col gap-2.5 ies-card p-5 transition-[border-color,box-shadow] hover:border-khaki hover:shadow-md"
                      >
                        <span className="flex items-start justify-between gap-3 font-semibold text-charcoal">
                          {s.name}
                          <ArrowLeft aria-hidden className="mt-1 size-4 shrink-0 text-muted transition-transform group-hover:-translate-x-0.5 group-hover:text-gold-ink ltr:rotate-180" />
                        </span>
                        <span className="flex flex-wrap gap-1.5">
                          {s.deliveryModes.map((m) => (
                            <Chip key={m}>{MODE_LABELS[m] ?? m}</Chip>
                          ))}
                          {s.requiresVerification && <Chip tone="info">تتطلب تحققاً من الأهلية</Chip>}
                        </span>
                        <span className="mt-auto border-t border-line pt-2.5 text-xs text-muted">{n ? `${n} مقدم خدمة` : "لا مقدمي خدمة مسجلين بعد"}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        <div className="lg:sticky lg:top-24 lg:self-start">
          <RequestBox categorySlug={category.slug} />
        </div>
      </div>
    </>
  );
}
