import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Chip, initialsOf } from "@/components/market/bits";
import { ContactBox, Facts, ProfileHero, Section, ServiceList } from "@/components/market/ProfileParts";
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
  return (
    <>
      <ProfileHero
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "المهندسون", href: "/engineers" }, { label: p.displayName }]}
        name={p.displayName}
        initials={initialsOf(p.displayName)}
        subtitle={p.title || e.specialty || "مهندس"}
        verified={p.status === "verified"}
        place={[p.governorate, p.city].filter(Boolean).join("، ") || null}
        chips={
          <>
            {p.remote && <Chip>عن بُعد</Chip>}
            {p.onsite && <Chip>ميداني</Chip>}
            {p.status === "pending_verification" && <Chip tone="info">بانتظار التحقق من المؤهلات</Chip>}
          </>
        }
        stats={[
          ["أعمال مكتملة عبر المنصة", p.completedCount ? String(p.completedCount) : "—"],
          ["التقييم", e.ratings.count ? `${e.ratings.average} / 5` : "—"],
          ["سنوات الخبرة", p.yearsExperience ?? "—"],
          ["الخدمات", String(e.services.length)],
        ]}
        sections={[
          ...(p.bio ? [{ id: "about", label: "نبذة" }] : []),
          { id: "services", label: "الخدمات" },
          { id: "qualifications", label: "المؤهلات والخبرة" },
          { id: "record", label: "السجل على المنصة" },
          ...(e.ratings.recent.length ? [{ id: "reviews", label: "آراء العملاء" }] : []),
        ]}
      />
      <div className="mx-auto grid max-w-7xl gap-6 px-6 py-10 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {p.bio && (
            <Section id="about" title="نبذة">
              <p className="whitespace-pre-line text-sm leading-8 text-charcoal">{p.bio}</p>
            </Section>
          )}
          <Section id="services" title="الخدمات">
            <ServiceList services={e.services} />
          </Section>
          <Section id="qualifications" title="المؤهلات والخبرة">
            <Facts
              items={[
                ["التخصص", e.specialty],
                ["تخصصات فرعية", p.subSpecialties.join("، ")],
                ["الشهادة", p.degree],
                ["الجامعة", p.university],
                ["سنة التخرج", p.graduationYear],
                ["سنوات الخبرة", p.yearsExperience],
                ["الشهادات المهنية", p.certificates.join("، ")],
                ["البرامج", p.software.join("، ")],
                ["اللغات", p.languages.join("، ")],
              ]}
            />
          </Section>
          <Section id="record" title="السجل على المنصة">
            <Facts
              items={[
                ["أعمال مكتملة عبر المنصة", p.completedCount ? String(p.completedCount) : "لا يوجد بعد"],
                ["التقييمات", e.ratings.count ? <span data-testid="provider-rating">{e.ratings.average} من 5 ({e.ratings.count} تقييم)</span> : "تظهر بعد أول عمل مكتمل عبر المنصة"],
                ["التوفر", p.availability],
                ["ملاحظة التسعير", p.pricingNote],
              ]}
            />
          </Section>
          {e.ratings.recent.length > 0 && (
            <Section id="reviews" title="آراء العملاء">
              <ul className="space-y-3 text-sm" data-testid="provider-reviews">
                {e.ratings.recent.map(({ r, client }) => (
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
        </div>
        <div className="lg:sticky lg:top-24 lg:self-start">
          <ContactBox accepting={p.acceptingRequests} />
        </div>
      </div>
    </>
  );
}
