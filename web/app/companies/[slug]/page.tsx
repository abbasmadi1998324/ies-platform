import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { initialsOf } from "@/components/market/bits";
import { AcceptingChip, ChipList, ContactBox, Facts, MobileRequestBar, ProfileHero, Section, ServiceGroups, TrustPanel } from "@/components/market/ProfileParts";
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
      <ProfileHero
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الشركات والمكاتب", href: "/companies" }, { label: co.name }]}
        name={co.name}
        initials={initialsOf(co.name)}
        subtitle={[COMPANY_KINDS[co.kind] ?? "شركة", co.foundedYear ? `تأسست ${co.foundedYear}` : null].filter(Boolean).join(" · ")}
        verified={co.status === "verified"}
        place={[co.governorate, co.city].filter(Boolean).join("، ") || null}
        chips={<AcceptingChip accepting={co.acceptingRequests} />}
        actions={
          <a href="#request" className="inline-flex min-h-11 items-center rounded-btn bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-strong">
            اطلب خدمة أو عرض سعر
          </a>
        }
        stats={[
          ["أعمال مكتملة عبر المنصة", co.completedCount ? String(co.completedCount) : "—"],
          ["التقييم", c.ratings.count ? `${c.ratings.average} من 5 (${c.ratings.count})` : "—"],
          ["سنة التأسيس", co.foundedYear ?? "—"],
          ["الخدمات", String(c.services.length)],
        ]}
        sections={[
          { id: "about", label: "عن الجهة", hidden: !co.description && !c.specialties.length },
          { id: "services", label: "الخدمات" },
          { id: "team", label: "فريق العمل", hidden: !c.team.length },
          { id: "info", label: "السجل والتقييمات" },
          { id: "reviews", label: "آراء العملاء", hidden: !c.ratings.recent.length },
          { id: "request", label: "طلب خدمة" },
        ]}
      />
      <div className="mx-auto grid max-w-7xl gap-6 px-6 pb-28 pt-10 lg:grid-cols-[1fr_340px] lg:pb-10">
        <div className="min-w-0 space-y-6">
          {(co.description || c.specialties.length > 0) && (
            <Section id="about" title="عن الجهة">
              {co.description && <p className="whitespace-pre-line text-sm leading-8 text-charcoal">{co.description}</p>}
              {c.specialties.length > 0 && (
                <div className={co.description ? "mt-5 border-t border-line pt-5" : ""}>
                  <h3 className="mb-2 text-xs text-muted">التخصصات</h3>
                  <ChipList items={c.specialties} />
                </div>
              )}
            </Section>
          )}
          <Section id="services" title="الخدمات">
            <ServiceGroups services={c.services} accepting={co.acceptingRequests} />
          </Section>
          {c.team.length > 0 && (
            <Section id="team" title="فريق العمل">
              <ul className="grid gap-3 sm:grid-cols-2">
                {c.team.map((m, i) => (
                  <li key={i} className="flex items-center gap-3 border border-line p-3 text-sm rounded-lg">
                    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-heading font-bold text-beige-light">
                      {initialsOf(m.name ?? "")}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-medium text-charcoal">{m.name}</span>
                      {m.title && <span className="block text-xs text-muted">{m.title}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">يظهر هنا فقط من اختار من أعضاء الفريق الظهور في الصفحة العامة.</p>
            </Section>
          )}
          <Section id="info" title="السجل على المنصة">
            <Facts
              items={[
                ["نوع الجهة", COMPANY_KINDS[co.kind] ?? "شركة"],
                ["سنة التأسيس", co.foundedYear],
                ["عدد الكادر", co.staffCount],
                ["مكان العمل", [co.governorate, co.city].filter(Boolean).join("، ") || null],
                ["أعمال مكتملة عبر المنصة", co.completedCount ? String(co.completedCount) : "لا يوجد بعد"],
                ["التقييمات", c.ratings.count ? <span data-testid="provider-rating">{c.ratings.average} من 5 ({c.ratings.count} تقييم)</span> : "تظهر بعد أول عمل مكتمل عبر المنصة"],
                ["على المنصة منذ", fmtDate(co.createdAt)],
              ]}
            />
          </Section>
          {c.ratings.recent.length > 0 && (
            <Section id="reviews" title="آراء العملاء">
              <ul className="space-y-3 text-sm" data-testid="provider-reviews">
                {c.ratings.recent.map((r) => (
                  <li key={r.id} className="rounded-lg border-s-2 border-olive bg-surface-2 p-4">
                    <p className="font-semibold text-charcoal">
                      {r.rating} / 5 <span className="font-normal text-muted">· {r.author} · {fmtDate(r.createdAt)}</span>
                    </p>
                    <p className="whitespace-pre-line text-charcoal">{r.comment}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
        <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <ContactBox accepting={co.acceptingRequests} />
          <TrustPanel kind="company" status={co.status} verifiedAt={co.verifiedAt} completed={co.completedCount} ratingCount={c.ratings.count} />
        </div>
      </div>
      <MobileRequestBar name={co.name} accepting={co.acceptingRequests} />
    </>
  );
}
