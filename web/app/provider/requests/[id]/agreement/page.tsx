import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/components/ui/Loading";
import AgreementView from "@/components/market/agreements/AgreementView";

export const metadata: Metadata = { title: "الاتفاق", robots: { index: false } };

export default function ProviderAgreementPage({ params }: PageProps<"/provider/requests/[id]/agreement">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AgreementView requestId={id} viewer="provider" />;
}
