import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Chip, initialsOf } from "@/components/market/bits";
import { AcceptingChip, ChipList, ContactBox, Facts, MobileRequestBar, ProfileHero, ProfileLinks, Section, ServiceGroups, TrustPanel } from "@/components/market/ProfileParts";
import { getEngineer } from "@/lib/market/providers";
import { fmtDate } from "@/lib/format";

export async function generateMetadata({ params }: PageProps<"/engineers/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const e = await getEngineer(slug);
  if (!e) notFound();
  const p = e.profile;
  return {
    title: `${p.displayName}${p.title ? ` — ${p.title}` : ""}`,
    description: (p.bio || `${p.displayName}، ${e.specialty ?? "مهندس"}${p.governorate ? ` في ${p.governorate}` : ""}.`).slice(0, 160),
    alternates: { canonical: `/engineers/${slug}` },
    // الملفات غير الموثّقة لا تُفهرس
    robots: p.status === "verified" || p.status === "active" ? undefined : { index: false },
  };
}

export default function EngineerProfilePage({ params }: PageProps<"/engineers/[slug]">) {
  return (
    <Suspense fallback={<div className="h-[60vh] animate-pulse bg-sand" />}>
      <Profile params={params} />
    </Suspense>
  );
}

async function Profile({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const e = await getEngineer(slug);
  if (!e) notFound();
  const p = e.profile;
  const hasSkills = p.subSpecialties.length + p.software.length + p.languages.length > 0;
  return (
    <>
      <ProfileHero
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "المهندسون", href: "/engineers" }, { label: p.displayName }]}
        name={p.displayName}
        initials={initialsOf(p.displayName)}
        subtitle={[p.title, e.specialty && e.specialty !== p.title ? e.specialty : null].filter(Boolean).join(" · ") || "مهندس"}
        verified={p.status === "verified"}
        place={[p.governorate, p.city].filter(Boolean).join("، ") || null}
        chips={
          <>
            <AcceptingChip accepting={p.acceptingRequests} />
            {p.remote && <Chip>عن بُعد</Chip>}
            {p.onsite && <Chip>ميداني</Chip>}
          </>
        }
        actions={
          <a href="#request" className="inline-flex min-h-11 items-center rounded-sm bg-ies-gold px-5 text-sm font-semibold text-ies-charcoal transition-colors hover:bg-ies-gold600">
            اطلب خدمة
          </a>
        }
        stats={[
          ["أعمال مكتملة عبر المنصة", p.completedCount ? String(p.completedCount) : "—"],
          ["التقييم", e.ratings.count ? `${e.ratings.average} من 5 (${e.ratings.count})` : "—"],
          ["سنوات الخبرة", p.yearsExperience ?? "—"],
          ["الخدمات", String(e.services.length)],
        ]}
        sections={[
          { id: "about", label: "نبذة", hidden: !p.bio },
          { id: "services", label: "الخدمات" },
          { id: "qualifications", label: "المؤهلات والمهارات" },
          { id: "record", label: "السجل والتقييمات" },
          { id: "reviews", label: "آراء العملاء", hidden: !e.ratings.recent.length },
          { id: "request", label: "طلب خدمة" },
        ]}
      />
      <div className="mx-auto grid max-w-7xl gap-6 px-6 pb-28 pt-10 lg:grid-cols-[1fr_340px] lg:pb-10">
        <div className="min-w-0 space-y-6">
          {p.bio && (
            <Section id="about" title="نبذة مهنية">
              <p className="whitespace-pre-line text-sm leading-8 text-charcoal">{p.bio}</p>
            </Section>
          )}
          <Section id="services" title="الخدمات">
            <ServiceGroups services={e.services} accepting={p.acceptingRequests} />
          </Section>
          <Section id="qualifications" title="المؤهلات والمهارات">
            <Facts
              items={[
                ["التخصص", e.specialty],
                ["الشهادة", p.degree],
                ["الجامعة", p.university],
                ["سنة التخرج", p.graduationYear],
                ["سنوات الخبرة", p.yearsExperience],
                ["الشهادات المهنية", p.certificates.join("، ")],
              ]}
            />
            {hasSkills && (
              <div className="mt-6 space-y-4 border-t border-line pt-5">
                {p.subSpecialties.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs text-muted">تخصصات فرعية</h3>
                    <ChipList items={p.subSpecialties} />
                  </div>
                )}
                {p.software.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs text-muted">البرامج الهندسية</h3>
                    <ChipList items={p.software} />
                  </div>
                )}
                {p.languages.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-xs text-muted">اللغات</h3>
                    <ChipList items={p.languages} />
                  </div>
                )}
              </div>
            )}
          </Section>
          <Section id="record" title="السجل على المنصة">
            <Facts
              items={[
                ["أعمال مكتملة عبر المنصة", p.completedCount ? String(p.completedCount) : "لا يوجد بعد"],
                ["التقييمات", e.ratings.count ? <span data-testid="provider-rating">{e.ratings.average} من 5 ({e.ratings.count} تقييم)</span> : "تظهر بعد أول عمل مكتمل عبر المنصة"],
                ["طريقة العمل", [p.remote ? "عن بُعد" : null, p.onsite ? "ميداني" : null].filter(Boolean).join(" و") || null],
                ["التوفر", p.availability],
                ["ملاحظة التسعير", p.pricingNote],
                ["على المنصة منذ", fmtDate(p.createdAt)],
              ]}
            />
          </Section>
          {e.ratings.recent.length > 0 && (
            <Section id="reviews" title="آراء العملاء">
              <ul className="space-y-3 text-sm" data-testid="provider-reviews">
                {e.ratings.recent.map((r) => (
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
          <ContactBox accepting={p.acceptingRequests} />
          <TrustPanel kind="engineer" status={p.status} verifiedAt={p.verifiedAt} completed={p.completedCount} ratingCount={e.ratings.count} />
          {p.links.length > 0 && (
            <aside className="ies-card p-6">
              <p className="font-bold text-charcoal">روابط مهنية</p>
              <div className="mt-3">
                <ProfileLinks links={p.links} />
              </div>
            </aside>
          )}
        </div>
      </div>
      <MobileRequestBar name={p.displayName} accepting={p.acceptingRequests} />
    </>
  );
}
