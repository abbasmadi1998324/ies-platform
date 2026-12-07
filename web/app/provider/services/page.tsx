import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import ProviderShell from "@/components/provider/ProviderShell";
import ServicesPicker from "@/components/provider/ServicesPicker";
import Loading from "@/components/ui/Loading";
import { loadMyProvider } from "@/lib/market/provider-page";
import { MIN_COMPANY_SERVICES, MIN_ENGINEER_SERVICES } from "@/lib/market/provider-account";
import { getDb, schema } from "@/lib/db";

export const metadata: Metadata = { title: "خدماتي", robots: { index: false } };

export default function ServicesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const p = await loadMyProvider("/provider/services");
  if (p.kind === "new-company") redirect("/provider/profile");
  const db = await getDb();
  const rows = await db
    .select({ id: schema.services.id, name: schema.services.name, groupName: schema.services.groupName, requiresVerification: schema.services.requiresVerification, catSlug: schema.serviceCategories.slug, catName: schema.serviceCategories.name })
    .from(schema.services)
    .innerJoin(schema.serviceCategories, eq(schema.serviceCategories.id, schema.services.categoryId))
    .where(eq(schema.services.isActive, true))
    .orderBy(asc(schema.serviceCategories.sort), asc(schema.services.sort));
  const cats = new Map<string, { slug: string; name: string; services: { id: string; name: string; groupName: string | null; requiresVerification: boolean }[] }>();
  for (const r of rows) {
    if (!cats.has(r.catSlug)) cats.set(r.catSlug, { slug: r.catSlug, name: r.catName, services: [] });
    cats.get(r.catSlug)!.services.push({ id: r.id, name: r.name, groupName: r.groupName, requiresVerification: r.requiresVerification });
  }
  const current = p.kind === "engineer" ? p.engineer.services : p.company.services;
  const selected = Object.fromEntries(current.map((s) => [s.serviceId, s.priceFrom]));
  const min = p.kind === "engineer" ? MIN_ENGINEER_SERVICES : MIN_COMPANY_SERVICES;
  const canEdit = p.kind === "engineer" || p.ctx.kind !== "company" || p.ctx.canEdit;

  return (
    <ProviderShell
      title="الخدمات"
      description={`اختر الخدمات التي تقدمها فعلاً (${min === 1 ? "خدمة واحدة" : `${min} خدمات`} على الأقل). السعر «يبدأ من» اختياري وتقديري؛ السعر النهائي في عرض كل طلب.`}
      current="/provider/services"
      company={p.kind === "company"}
    >
      {canEdit ? (
        <ServicesPicker categories={[...cats.values()]} selected={selected} min={min} verified={p.status === "verified"} />
      ) : (
        <p className="text-sm text-muted">
          تعديل الخدمات لمالك الحساب أو مدير الشركة. <Link href="/provider" className="underline">العودة</Link>
        </p>
      )}
    </ProviderShell>
  );
}
