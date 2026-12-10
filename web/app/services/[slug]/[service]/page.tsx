import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AlertTriangle } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import { Chip, EmptyState, initialsOf, MODE_LABELS, PROVIDER_LABELS, ProviderCard } from "@/components/market/bits";
import RequestBox from "@/components/market/RequestBox";
import { getService } from "@/lib/market/catalog";
import { searchCompanies, searchEngineers, COMPANY_KINDS } from "@/lib/market/providers";

export async function generateMetadata({ params }: PageProps<"/services/[slug]/[service]">): Promise<Metadata> {
  const { service } = await params;
  const row = await getService(service);
  if (!row || row.category.slug !== (await params).slug) notFound();
  return {
    title: `${row.service.name} — ${row.category.name}`,
    description: row.service.description || `${row.service.name} في العراق: اطلب الخدمة من مهندسين ومكاتب هندسية وقارن العروض. ${row.category.description}`,
    alternates: { canonical: `/services/${row.category.slug}/${row.service.slug}` },
  };
}

export default function ServicePage({ params }: PageProps<"/services/[slug]/[service]">) {
  return (
    <Suspense fallback={<div className="h-[60vh] animate-pulse bg-sand" />}>
      <ServiceDetail params={params} />
    </Suspense>
  );
}

async function ServiceDetail({ params }: { params: Promise<{ slug: string; service: string }> }) {
  const { slug, service } = await params;
  const row = await getService(service);
  if (!row || row.category.slug !== slug) notFound();
  const { service: s, category: c } = row;
  const [engineers, companies] = await Promise.all([searchEngineers({ service: s.slug, limit: 12 }), searchCompanies({ service: s.slug, limit: 12 })]);

  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الخدمات", href: "/services" }, { label: c.name, href: `/services/${c.slug}` }, { label: s.name }]}
        title={s.name}
        description={s.description || c.description}
      />
      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-12 lg:grid-cols-[1fr_320px]">
        <div className="space-y-10">
          <dl className="grid gap-px border border-charcoal/10 bg-charcoal/10 sm:grid-cols-3">
            <div className="bg-white p-4">
              <dt className="text-xs text-muted">طريقة التنفيذ</dt>
              <dd className="mt-2 flex flex-wrap gap-1.5">
                {s.deliveryModes.map((m) => (
                  <Chip key={m}>{MODE_LABELS[m] ?? m}</Chip>
                ))}
              </dd>
            </div>
            <div className="bg-white p-4">
              <dt className="text-xs text-muted">يقدمها</dt>
              <dd className="mt-2 flex flex-wrap gap-1.5">
                {s.providerTypes.map((p) => (
                  <Chip key={p}>{PROVIDER_LABELS[p] ?? p}</Chip>
                ))}
              </dd>
            </div>
            <div className="bg-white p-4">
              <dt className="text-xs text-muted">الأهلية</dt>
              <dd className="mt-2 text-sm text-charcoal">{s.requiresVerification ? "مقدمو خدمة تحققت المنصة من مؤهلاتهم فقط" : "حسب ملف مقدم الخدمة"}</dd>
            </div>
          </dl>

          {s.notice && (
            <p className="flex gap-2 border border-warn/30 bg-warn-soft p-4 text-sm leading-7 text-warn">
              <AlertTriangle aria-hidden className="mt-1 size-4 shrink-0" /> {s.notice}
            </p>
          )}

          <section aria-labelledby="how-h">
            <h2 id="how-h" className="text-lg font-bold text-charcoal">كيف تُطلب الخدمة عبر المنصة</h2>
            <ol className="mt-4 grid gap-3 text-sm leading-7 text-muted sm:grid-cols-2">
              {[
                "تصف طلبك وترفع المخططات والصور وتحدد الموقع أو العمل عن بُعد.",
                "يصل الطلب إلى المهندسين والشركات المطابقين للتخصص والموقع فيقدمون عروضهم.",
                "تقارن العروض (السعر، المدة، المخرجات، التعديلات المشمولة) وتختار.",
                "يُعد اتفاق يوافق عليه الطرفان، ثم التنفيذ على مراحل والتسليم عبر مساحة العمل.",
              ].map((t, i) => (
                <li key={i} className="flex gap-3 border border-charcoal/10 bg-white p-4">
                  <span className="text-lg font-bold text-gold-ink">{String(i + 1).padStart(2, "0")}</span>
                  {t}
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="prov-h">
            <h2 id="prov-h" className="text-lg font-bold text-charcoal">مقدمو هذه الخدمة</h2>
            {engineers.length + companies.length === 0 ? (
              <div className="mt-4">
                <EmptyState title="لا يوجد مقدمو خدمة مسجلون لهذه الخدمة بعد">المهندسون والمكاتب الذين يضيفون هذه الخدمة إلى ملفاتهم المهنية يظهرون هنا.</EmptyState>
              </div>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {engineers.map((e) => (
                  <ProviderCard
                    key={e.slug}
                    p={{
                      href: `/engineers/${e.slug}`,
                      name: e.name,
                      subtitle: e.title || e.specialty || "مهندس",
                      place: [e.governorate, e.city].filter(Boolean).join("، ") || null,
                      verified: e.status === "verified",
                      completed: e.completed,
                      initials: initialsOf(e.name),
                      tags: [e.remote ? "عن بُعد" : "", e.onsite ? "ميداني" : ""].filter(Boolean),
                    }}
                  />
                ))}
                {companies.map((co) => (
                  <ProviderCard
                    key={co.slug}
                    p={{
                      href: `/companies/${co.slug}`,
                      name: co.name,
                      subtitle: COMPANY_KINDS[co.kind] ?? "شركة",
                      place: [co.governorate, co.city].filter(Boolean).join("، ") || null,
                      verified: co.status === "verified",
                      completed: co.completed,
                      initials: initialsOf(co.name),
                      tags: [],
                    }}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
        <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <RequestBox categorySlug={c.slug} serviceSlug={s.slug} />
          <Link href={`/services/${c.slug}`} className="block text-center text-sm text-muted hover:text-charcoal">
            خدمات أخرى في {c.name}
          </Link>
        </div>
      </div>
    </>
  );
}
