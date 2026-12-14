import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import FilterBar from "@/components/market/FilterBar";
import { EmptyState, ProviderCard } from "@/components/market/bits";
import { engineerCard } from "@/components/market/providerCards";
import { listSpecialties } from "@/lib/market/catalog";
import { EXPERIENCE_RANGES, MIN_RATINGS_FOR_FILTER, parseExperience, ratingFilterAvailable, searchEngineers } from "@/lib/market/providers";
import { one, type SP } from "@/lib/market/params";
import { governorates } from "@/lib/data/request-fields";

export const metadata: Metadata = {
  title: "المهندسون",
  description: "ابحث عن مهندسين مستقلين في العراق حسب التخصص والمحافظة وطريقة العمل، واطّلع على ملفاتهم المهنية وخدماتهم.",
  alternates: { canonical: "/engineers" },
};

export default function EngineersPage({ searchParams }: PageProps<"/engineers">) {
  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "المهندسون" }]}
        title="المهندسون"
        description="مهندسون مستقلون يقدمون خدماتهم عبر المنصة. الترتيب: الموثّقون أولاً ثم الأكثر أعمالاً مكتملة عبر المنصة — لا ترتيب مدفوع."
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
    mode: (["remote", "onsite"] as const).find((m) => m === one(sp, "mode")),
    verified: one(sp, "verified") === "1",
    experience: parseExperience(one(sp, "experience")),
    accepting: one(sp, "accepting") === "1",
    rated: one(sp, "rated") === "1",
  };
  const [specialties, rows, ratingFilter] = await Promise.all([listSpecialties(), searchEngineers(f), ratingFilterAvailable("engineer")]);
  const filtered = Object.values(f).some(Boolean);
  return (
    <div className="space-y-8">
      <FilterBar
        action="/engineers"
        q={f.q}
        qPlaceholder="اسم المهندس أو المسمى أو مهارة"
        selects={[
          { name: "specialty", label: "التخصص", value: f.specialty, options: specialties.map((s) => ({ value: s.slug, label: s.name })) },
          { name: "governorate", label: "المحافظة", value: f.governorate, options: governorates },
          { name: "mode", label: "طريقة العمل", value: f.mode, options: [{ value: "remote", label: "عن بُعد" }, { value: "onsite", label: "ميداني" }] },
          { name: "experience", label: "الخبرة", value: f.experience, options: EXPERIENCE_RANGES.map((r) => ({ value: r.value, label: r.label })) },
        ]}
        checkbox={{ name: "verified", label: "موثّق فقط", checked: f.verified }}
        checks={[
          { name: "accepting", label: "يستقبل الطلبات الآن", checked: f.accepting },
          // يظهر فقط حين يوجد مقدم خدمة له تقييمات كافية؛ أو إن كان مفعّلاً في الرابط
          ...(ratingFilter || f.rated ? [{ name: "rated", label: `تقييم 4 فأكثر (${MIN_RATINGS_FOR_FILTER} تقييمات على الأقل)`, checked: f.rated }] : []),
        ]}
        hidden={{ service: f.service }}
        resetHref={filtered ? "/engineers" : undefined}
      />
      {rows.length === 0 ? (
        <EmptyState
          title={filtered ? "لا نتائج مطابقة" : "لا يوجد مهندسون مسجلون بعد"}
          action={
            <Link href="/join#engineer" className="inline-flex rounded-sm bg-ies-gold px-5 py-2.5 text-sm font-semibold text-ies-charcoal hover:bg-ies-gold600 hover:text-ies-charcoal">
              انضم كمهندس
            </Link>
          }
        >
          {filtered ? "جرّب تخفيف معايير التصفية." : "المنصة في بداية استقبال المهندسين. تظهر الملفات هنا بعد التسجيل واستكمال الملف واختيار الخدمات."}
        </EmptyState>
      ) : (
        <>
          <p className="text-sm text-muted">{rows.length} مهندس</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((e) => (
              <ProviderCard key={e.slug} p={engineerCard(e)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
