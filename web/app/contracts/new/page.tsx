import type { Metadata } from "next";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import SpecBuilder from "@/components/contracts/SpecBuilder";
import { getCurrentUser } from "@/lib/auth/session";
import { specTypeInfo, type SpecType } from "@/lib/contracts/library";
import { isHouseType } from "@/lib/contracts/house";
import { emptySpec } from "@/lib/contracts/spec";
import MemberGate from "@/components/auth/MemberGate";

export const metadata: Metadata = { title: "عقد جديد", robots: { index: false } };

export default function NewContractPage({ searchParams }: PageProps<"/contracts/new">) {
  return (
    <Suspense fallback={<Loading />}>
      <Loader searchParams={searchParams} />
    </Suspense>
  );
}

async function Loader({ searchParams }: { searchParams: PageProps<"/contracts/new">["searchParams"] }) {
  const sp = await searchParams;
  const house = sp.kind === "house";
  const type = typeof sp.type === "string" && (house ? isHouseType(sp.type) : specTypeInfo(sp.type)) ? (sp.type as SpecType) : undefined;
  const user = await getCurrentUser();
  return (
    <>
      <PageHeader
        title={house ? "عقد بناء منزل سكني" : "عقد احترافي جديد"}
        description={
          house
            ? "الفقرات الأساسية للبناء: اختر النوع واكتب التفاصيل، وأضف الفقرات الثانوية إذا احتجتها. تُحفظ المسودة تلقائياً، ولا يُطلب الاسم والرقم إلا عند الإصدار."
            : "عقد شامل يُبنى من فقرات عمل: يجيب الطرف الأول عن سؤال كل فقرة، ويوافق الطرف الثاني أو يقترح تعديلاً. تُحفظ المسودة تلقائياً، ولا يُطلب الاسم والرقم إلا عند الإصدار."
        }
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "العقود", href: "/contracts" }, { label: house ? "عقد منزل سكني" : "عقد احترافي" }]}
      />
      <MemberGate next={`/contracts/new${house ? `?kind=house${type ? `&type=${type}` : ""}` : type ? `?type=${type}` : ""}`} tool="العقود الهندسية">
      <div className="mx-auto max-w-5xl px-6 py-10">
        <SpecBuilder key={`${house ? "house" : "pro"}-${type ?? "none"}`} initialData={emptySpec(type, house ? "house" : undefined)} contact={{ name: user?.fullName ?? null, phone: user?.phone ?? null }} />
      </div>
      </MemberGate>
    </>
  );
}
