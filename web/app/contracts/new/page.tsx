import type { Metadata } from "next";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import ContractBuilder from "@/components/contracts/ContractBuilder";
import { getCurrentUser } from "@/lib/auth/session";
import { emptyContract, typeInfo, type ContractType } from "@/lib/contracts/types";

export const metadata: Metadata = { title: "عقد جديد | الحلول الهندسية", robots: { index: false } };

export default function NewContractPage({ searchParams }: PageProps<"/contracts/new">) {
  return (
    <>
      <PageHeader
        title="عقد مقاولة جديد"
        description="املأوا النقاط مرحلةً بمرحلة. تُحفظ المسودة عند الانتقال بين المراحل، ولا يُطلب الاسم والرقم إلا عند الإصدار."
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "العقود", href: "/contracts" }, { label: "عقد جديد" }]}
      />
      <div className="mx-auto max-w-5xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <Loader searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Loader({ searchParams }: { searchParams: PageProps<"/contracts/new">["searchParams"] }) {
  const sp = await searchParams;
  const type = typeof sp.type === "string" && typeInfo(sp.type) ? (sp.type as ContractType) : undefined;
  const user = await getCurrentUser();
  return (
    <ContractBuilder
      initialData={emptyContract(type)}
      initialStep={type ? 1 : 0}
      contact={{ name: user?.fullName ?? null, phone: user?.phone ?? null }}
    />
  );
}
