import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import JobForm from "@/components/jobs/JobForm";
import { requireUser } from "@/lib/auth/session";
import { governorates } from "@/lib/data/request-fields";
import type { Experience, JobType, WorkMode } from "@/lib/jobs/core";
import { activeSpecialties, canManage, getJob, postingCompanies } from "@/lib/jobs/server";

export const metadata: Metadata = { title: "تعديل إعلان وظيفة", robots: { index: false } };

export default function EditJobPage({ params }: PageProps<"/careers/[slug]/edit">) {
  return (
    <>
      <PageHeader title="تعديل إعلان الوظيفة" crumbs={[{ label: "الوظائف", href: "/careers" }, { label: "إعلاناتي", href: "/careers/mine" }, { label: "تعديل" }]} />
      <Suspense fallback={<Loading />}>
        <View params={params} />
      </Suspense>
    </>
  );
}

async function View({ params }: { params: PageProps<"/careers/[slug]/edit">["params"] }) {
  const { slug } = await params;
  const user = await requireUser(undefined, `/careers/${slug}/edit`);
  const j = await getJob(slug);
  if (!j || !canManage(user, j)) notFound();
  const [companies, specialties] = await Promise.all([postingCompanies(j.ownerId), activeSpecialties()]);
  return (
    <JobForm
      slug={j.slug}
      initial={{
        orgName: j.orgName,
        companyId: j.companyId,
        title: j.title,
        specialtyId: j.specialtyId,
        governorate: j.governorate,
        city: j.city ?? "",
        workMode: j.workMode as WorkMode,
        jobType: j.jobType as JobType,
        experience: j.experience as Experience,
        positions: j.positions,
        salaryMin: j.salaryMin,
        salaryMax: j.salaryMax,
        description: j.description,
        requirements: j.requirements,
        benefits: j.benefits,
        applyWhatsapp: j.applyWhatsapp ? `0${j.applyWhatsapp.replace(/^964/, "")}` : "",
        applyEmail: j.applyEmail ?? "",
      }}
      companies={companies}
      specialties={specialties}
      governorates={governorates.map((g) => g.value)}
      isAdmin={user.role === "admin"}
    />
  );
}
