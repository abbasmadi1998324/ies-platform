import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import { listSpecialties } from "@/lib/market/catalog";

export const metadata: Metadata = { title: "التخصصات الهندسية", description: "التخصصات الهندسية في المنصة: تصفح المهندسين والشركات حسب التخصص.", alternates: { canonical: "/specialties" } };

export default function SpecialtiesPage() {
  return (
    <>
      <PageHeader crumbs={[{ label: "الرئيسية", href: "/" }, { label: "التخصصات" }]} title="التخصصات الهندسية" description="اختر التخصص لعرض المهندسين والشركات العاملين فيه." />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Suspense fallback={<div className="h-64 animate-pulse bg-sand" />}>
          <List />
        </Suspense>
      </div>
    </>
  );
}

async function List() {
  const rows = await listSpecialties();
  return (
    <ul className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((s) => (
        <li key={s.id} className="flex items-center justify-between gap-3 bg-white p-5">
          <span className="font-semibold text-charcoal">{s.name}</span>
          <span className="flex gap-3 text-sm">
            <Link href={`/engineers?specialty=${s.slug}`} className="text-muted hover:text-gold-ink">المهندسون</Link>
            <Link href={`/companies?specialty=${s.slug}`} className="text-muted hover:text-gold-ink">الشركات</Link>
          </span>
        </li>
      ))}
    </ul>
  );
}
