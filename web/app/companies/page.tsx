import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import FilterBar from "@/components/market/FilterBar";
import { EmptyState, ProviderCard } from "@/components/market/bits";
import { companyCard } from "@/components/market/providerCards";
import { listSpecialties } from "@/lib/market/catalog";
import { COMPANY_KINDS, EXPERIENCE_RANGES, MIN_RATINGS_FOR_FILTER, parseExperience, ratingFilterAvailable, searchCompanies } from "@/lib/market/providers";
import { one, type SP } from "@/lib/market/params";
import { governorates } from "@/lib/data/request-fields";

export const metadata: Metadata = {
  title: "الشركات والمكاتب الهندسية",
  description: "مكاتب هندسية وشركات تصميم ومقاولات في العراق: تصفح ملفاتها وخدماتها وفريقها المعلن.",
  alternates: { canonical: "/companies" },
};

export default function CompaniesPage({ searchParams }: PageProps<"/companies">) {
  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الشركات والمكاتب" }]}
        title="الشركات والمكاتب الهندسية"
        description="مكاتب وشركات هندسية وشركات مقاولات مسجلة في المنصة. الترتيب: الموثّقة أولاً ثم الأكثر أعمالاً مكتملة."
      />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Suspense fallback={<div className="h-96 animate-pulse bg-sand" />}>
          <Results searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Results({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const f = {
    q: one(sp, "q"),
    specialty: one(sp, "specialty"),
    service: one(sp, "service"),
    governorate: one(sp, "governorate"),
    kind: COMPANY_KINDS[one(sp, "kind") ?? ""] ? one(sp, "kind") : undefined,
    verified: one(sp, "verified") === "1",
    experience: parseExperience(one(sp, "experience")),
    accepting: one(sp, "accepting") === "1",
    rated: one(sp, "rated") === "1",
  };
  const [specialties, rows, ratingFilter] = await Promise.all([listSpecialties(), searchCompanies(f), ratingFilterAvailable("company")]);
  const filtered = Object.values(f).some(Boolean);
  return (
    <div className="space-y-8">
      <FilterBar
        action="/companies"
        q={f.q}
        qPlaceholder="اسم الشركة أو المكتب"
        selects={[
          { name: "kind", label: "النوع", value: f.kind, options: Object.entries(COMPANY_KINDS).map(([value, label]) => ({ value, label })) },
          { name: "specialty", label: "التخصص", value: f.specialty, options: specialties.map((s) => ({ value: s.slug, label: s.name })) },
          { name: "governorate", label: "المحافظة", value: f.governorate, options: governorates },
          { name: "experience", label: "سنوات العمل", value: f.experience, options: EXPERIENCE_RANGES.map((r) => ({ value: r.value, label: r.label.replace("سنوات", "سنوات منذ التأسيس") })) },
        ]}
        checkbox={{ name: "verified", label: "موثّقة فقط", checked: f.verified }}
        checks={[
          { name: "accepting", label: "تستقبل الطلبات الآن", checked: f.accepting },
          ...(ratingFilter || f.rated ? [{ name: "rated", label: `تقييم 4 فأكثر (${MIN_RATINGS_FOR_FILTER} تقييمات على الأقل)`, checked: f.rated }] : []),
        ]}
        hidden={{ service: f.service }}
        resetHref={filtered ? "/companies" : undefined}
      />
      {rows.length === 0 ? (
        <EmptyState
          title={filtered ? "لا نتائج مطابقة" : "لا توجد شركات أو مكاتب مسجلة بعد"}
          action={
            <Link href="/join#company" className="inline-flex rounded-sm bg-ies-gold px-5 py-2.5 text-sm font-semibold text-ies-charcoal hover:bg-ies-gold600 hover:text-ies-charcoal">
              سجّل شركتك أو مكتبك
            </Link>
          }
        >
          {filtered ? "جرّب تخفيف معايير التصفية." : "تظهر ملفات الشركات هنا بعد التسجيل واستكمال الملف."}
        </EmptyState>
      ) : (
        <>
          <p className="text-sm text-muted">{rows.length} جهة</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((c) => (
              <ProviderCard key={c.slug} p={companyCard(c)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
