import type { ReactNode } from "react";
import PageHeader from "@/components/ui/PageHeader";

export default function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <>
      <PageHeader title={title} description={`آخر تحديث: ${updated}`} crumbs={[{ label: "الرئيسية", href: "/" }, { label: title }]} />
      <article className="mx-auto max-w-3xl px-6 py-12 text-sm leading-8 text-charcoal [&_h2]:mb-3 [&_h2]:mt-10 [&_h2]:text-base [&_h2]:font-bold [&_li]:ms-5 [&_li]:list-disc [&_p]:mb-4 [&_ul]:mb-4 [&_ul]:space-y-1">
        {children}
      </article>
    </>
  );
}
