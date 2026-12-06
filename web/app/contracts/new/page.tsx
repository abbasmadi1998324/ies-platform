import type { Metadata } from "next";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import SpecBuilder from "@/components/contracts/SpecBuilder";
import { getCurrentUser } from "@/lib/auth/session";
import { specTypeInfo, type SpecType } from "@/lib/contracts/library";
import { emptySpec } from "@/lib/contracts/spec";

export const metadata: Metadata = { title: "عقد جديد | الحلول الهندسية", robots: { index: false } };

export default function NewContractPage({ searchParams }: PageProps<"/contracts/new">) {
  return (
    <>
      <PageHeader
        title="عقد مقاولة جديد"
        description="العقد يُبنى من فقرات عمل: يجيب الطرف الأول عن سؤال كل فقرة، ويوافق الطرف الثاني أو يقترح تعديلاً. تُحفظ المسودة تلقائياً، ولا يُطلب الاسم والرقم إلا عند الإصدار."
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
  const type = typeof sp.type === "string" && specTypeInfo(sp.type) ? (sp.type as SpecType) : undefined;
  const user = await getCurrentUser();
  return <SpecBuilder key={type ?? "none"} initialData={emptySpec(type)} contact={{ name: user?.fullName ?? null, phone: user?.phone ?? null }} />;
}
