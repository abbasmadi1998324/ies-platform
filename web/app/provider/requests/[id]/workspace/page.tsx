import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/components/ui/Loading";
import WorkspaceView from "@/components/market/workspace/WorkspaceView";

export const metadata: Metadata = { title: "مساحة العمل", robots: { index: false } };

export default function ProviderWorkspacePage({ params }: PageProps<"/provider/requests/[id]/workspace">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <WorkspaceView requestId={id} viewer="provider" />;
}
