import type { Metadata } from "next";
import { Suspense } from "react";
import ProviderShell from "@/components/provider/ProviderShell";
import { CompanyProfileForm, EngineerProfileForm } from "@/components/provider/ProfileForms";
import Loading from "@/components/ui/Loading";
import { loadMyProvider } from "@/lib/market/provider-page";
import { listSpecialties } from "@/lib/market/catalog";
import { COMPANY_KINDS } from "@/lib/market/providers";
import { governorates } from "@/lib/data/request-fields";

export const metadata: Metadata = { title: "الملف المهني", robots: { index: false } };

export default function ProfilePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const p = await loadMyProvider("/provider/profile");
  const specialties = (await listSpecialties()).map((s) => ({ value: s.id, label: s.name }));
  const kinds = Object.entries(COMPANY_KINDS).map(([value, label]) => ({ value, label }));

  if (p.kind === "engineer") {
    const e = p.engineer.profile;
    return (
      <ProviderShell title="الملف المهني" description="ما يراه العملاء في صفحتك العامة. رقم هاتفك ووثائقك لا تظهر للعموم." current="/provider/profile">
        <div className="border border-charcoal/10 bg-white p-6">
          <EngineerProfileForm
            specialties={specialties}
            governorates={governorates}
            initial={{
              displayName: e.displayName,
              slug: e.slug,
              title: e.title,
              specialtyId: e.specialtyId,
              subSpecialties: e.subSpecialties,
              governorate: e.governorate,
              city: e.city,
              remote: e.remote,
              onsite: e.onsite,
              bio: e.bio,
              degree: e.degree,
              university: e.university,
              graduationYear: e.graduationYear,
              yearsExperience: e.yearsExperience,
              certificates: e.certificates,
              languages: e.languages,
              software: e.software,
              pricingNote: e.pricingNote,
              availability: e.availability,
              links: e.links,
              acceptingRequests: e.acceptingRequests,
            }}
          />
        </div>
      </ProviderShell>
    );
  }

  const co = p.kind === "company" ? p.company.company : null;
  const readOnly = p.kind === "company" && !p.ctx.canEdit;
  return (
    <ProviderShell title={co ? "ملف الشركة" : "إنشاء ملف الشركة"} description="ما يراه العملاء في صفحة الشركة العامة." current="/provider/profile" company>
      <div className="border border-charcoal/10 bg-white p-6">
        {readOnly ? (
          <p className="text-sm text-muted">تعديل ملف الشركة لمالك الحساب أو مدير الشركة.</p>
        ) : (
          <CompanyProfileForm
            specialties={specialties}
            governorates={governorates}
            kinds={kinds}
            initial={
              co && {
                name: co.name,
                slug: co.slug,
                kind: co.kind,
                description: co.description,
                foundedYear: co.foundedYear,
                governorate: co.governorate,
                city: co.city,
                address: co.address,
                specialtyIds: co.specialtyIds,
                staffCount: co.staffCount,
                acceptingRequests: co.acceptingRequests,
              }
            }
          />
        )}
      </div>
    </ProviderShell>
  );
}
