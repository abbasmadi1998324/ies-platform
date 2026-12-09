import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MapPin } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import { Chip, initialsOf, VerifiedBadge } from "@/components/market/bits";
import { ContactBox, Facts, Section, ServiceList } from "@/components/market/ProfileParts";
import { COMPANY_KINDS, getCompany } from "@/lib/market/providers";
import { fmtDate } from "@/lib/format";

export async function generateMetadata({ params }: PageProps<"/companies/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = await getCompany(slug);
  if (!c) notFound();
  const co = c.company;
  return {
    title: co.name,
    description: (co.description || `${co.name}، ${COMPANY_KINDS[co.kind] ?? "شركة"}${co.governorate ? ` في ${co.governorate}` : ""}.`).slice(0, 160),
    alternates: { canonical: `/companies/${slug}` },
    robots: co.status === "verified" || co.status === "active" ? undefined : { index: false },
  };
}

export default function CompanyProfilePage({ params }: PageProps<"/companies/[slug]">) {
  return (
    <Suspense fallback={<div className="h-[60vh] animate-pulse bg-sand" />}>
      <Profile params={params} />
    </Suspense>
  );
}

async function Profile({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = await getCompany(slug);
  if (!c) notFound();
  const co = c.company;
  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الشركات والمكاتب", href: "/companies" }, { label: co.name }]}
        title={
          <span className="flex items-center gap-4">
            <span aria-hidden className="flex size-16 items-center justify-center bg-charcoal text-xl font-bold text-gold">
              {initialsOf(co.name)}
            </span>
            <span>
              <span className="flex flex-wrap items-center gap-2">
                {co.name} <VerifiedBadge verified={co.status === "verified"} />
              </span>
              <span className="mt-1 block text-base font-normal text-muted">{COMPANY_KINDS[co.kind] ?? "شركة"}</span>
            </span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2 text-sm">
            {co.governorate && (
              <span className="flex items-center gap-1">
                <MapPin aria-hidden className="size-4" /> {[co.governorate, co.city].filter(Boolean).join("، ")}
              </span>
            )}
            {co.status === "pending_verification" && <Chip tone="info">بانتظار التحقق من الوثائق</Chip>}
          </span>
        }
      />
      <div className="mx-auto grid max-w-7xl gap-6 px-6 py-10 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {co.description && (
            <Section title="عن الجهة">
              <p className="whitespace-pre-line text-sm leading-8 text-charcoal">{co.description}</p>
            </Section>
          )}
          <Section title="الخدمات">
            <ServiceList services={c.services} />
          </Section>
          <Section title="معلومات">
            <Facts
              items={[
                ["التخصصات", c.specialties.join("، ")],
                ["سنة التأسيس", co.foundedYear],
                ["عدد الكادر", co.staffCount],
                ["أعمال مكتملة عبر المنصة", co.completedCount ? String(co.completedCount) : "لا يوجد بعد"],
                ["التقييمات", c.ratings.count ? <span data-testid="provider-rating">{c.ratings.average} من 5 ({c.ratings.count} تقييم)</span> : "تظهر بعد أول عمل مكتمل عبر المنصة"],
              ]}
            />
          </Section>
          {c.ratings.recent.length > 0 && (
            <Section title="آراء العملاء">
              <ul className="space-y-3 text-sm" data-testid="provider-reviews">
                {c.ratings.recent.map(({ r, client }) => (
                  <li key={r.id} className="border-r-2 border-gold/50 pr-3">
                    <p className="font-semibold text-charcoal">
                      {r.rating} / 5 <span className="font-normal text-muted">· {client?.trim().split(" ")[0] || "عميل"} · {fmtDate(r.createdAt)}</span>
                    </p>
                    <p className="whitespace-pre-line text-charcoal">{r.comment}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {c.team.length > 0 && (
            <Section title="فريق العمل">
              <ul className="grid gap-3 sm:grid-cols-2">
                {c.team.map((m, i) => (
                  <li key={i} className="flex items-center gap-3 text-sm">
                    <span aria-hidden className="flex size-9 items-center justify-center bg-sand font-bold text-charcoal">
                      {initialsOf(m.name ?? "")}
                    </span>
                    <span>
                      <span className="block text-charcoal">{m.name}</span>
                      {m.title && <span className="block text-xs text-muted">{m.title}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
        <div className="lg:sticky lg:top-24 lg:self-start">
          <ContactBox accepting={co.acceptingRequests} />
        </div>
      </div>
    </>
  );
}
