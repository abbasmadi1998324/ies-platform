import type { Metadata } from "next";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import JobForm from "@/components/jobs/JobForm";
import { requireUser } from "@/lib/auth/session";
import { governorates } from "@/lib/data/request-fields";
import { activeSpecialties, postingCompanies } from "@/lib/jobs/server";

export const metadata: Metadata = { title: "انشر وظيفة هندسية مجاناً", robots: { index: false } };

export default function NewJobPage() {
  return (
    <>
      <PageHeader
        title="انشر وظيفة مجاناً"
        description="املأ التفاصيل مرة واحدة، والمهندسون يراسلونك مباشرة على واتساب أو البريد."
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الوظائف", href: "/careers" }, { label: "نشر وظيفة" }]}
      />
      <Suspense fallback={<Loading />}>
        <View />
      </Suspense>
    </>
  );
}

async function View() {
  const user = await requireUser(undefined, "/careers/new");
  const [companies, specialties] = await Promise.all([postingCompanies(user.id), activeSpecialties()]);
  return <JobForm companies={companies} specialties={specialties} governorates={governorates.map((g) => g.value)} isAdmin={user.role === "admin"} />;
}
