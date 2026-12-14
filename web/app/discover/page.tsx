import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import FilterBar from "@/components/market/FilterBar";
import { EmptyState, ProviderCard } from "@/components/market/bits";
import { companyCard, engineerCard } from "@/components/market/providerCards";
import { listSpecialties } from "@/lib/market/catalog";
import { EXPERIENCE_RANGES, MIN_RATINGS_FOR_FILTER, parseExperience, ratingFilterAvailable, searchProviders, type ProviderKind } from "@/lib/market/providers";
import { one, type SP } from "@/lib/market/params";
import { governorates } from "@/lib/data/request-fields";
import { chip } from "@/components/ui/controls";

/**
 * اكتشاف موحّد للمهندسين والشركات (اختياري): الصفحتان /engineers و/companies باقيتان كما هما.
 * القواعد نفسها: ملفات عامة فقط، والترتيب المعتمد (الموثّق ثم الأكثر إنجازاً ثم الأحدث) — لا ترتيب مدفوع.
 */
export const metadata: Metadata = {
  title: "ابحث عن مهندس أو شركة",
  description: "بحث وتصفية موحّدة في المهندسين المستقلين والشركات والمكاتب الهندسية في العراق حسب التخصص والمحافظة والخبرة والتوثيق.",
  alternates: { canonical: "/discover" },
};

const TYPES: { value: ProviderKind | undefined; label: string }[] = [
  { value: undefined, label: "الكل" },
  { value: "engineer", label: "مهندسون مستقلون" },
  { value: "company", label: "شركات ومكاتب" },
];

export default function DiscoverPage({ searchParams }: PageProps<"/discover">) {
  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "ابحث عن مهندس أو شركة" }]}
        title="ابحث عن مهندس أو شركة"
        description="مقدمو الخدمة الظاهرون للعموم فقط. الترتيب: الموثّقون أولاً ثم الأكثر أعمالاً مكتملة عبر المنصة ثم الأحدث — لا ترتيب مدفوع."
      />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-sand" />}>
          <Results searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Results({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const type = (["engineer", "company"] as const).find((t) => t === one(sp, "type"));
  const f = {
    q: one(sp, "q"),
    specialty: one(sp, "specialty"),
    service: one(sp, "service"),
    governorate: one(sp, "governorate"),
    verified: one(sp, "verified") === "1",
    experience: parseExperience(one(sp, "experience")),
    accepting: one(sp, "accepting") === "1",
    rated: one(sp, "rated") === "1",
  };
  const [specialties, found, ratingFilter] = await Promise.all([listSpecialties(), searchProviders({ ...f, type }), ratingFilterAvailable(type)]);
  const filtered = Object.values(f).some(Boolean);

  // روابط التبويب تحتفظ بالتصفية الحالية
  const tabHref = (t?: ProviderKind) => {
    const u = new URLSearchParams();
    if (t) u.set("type", t);
    for (const [k, v] of Object.entries(f)) if (v) u.set(k, v === true ? "1" : String(v));
    const s = u.toString();
    return s ? `/discover?${s}` : "/discover";
  };

  return (
    <div className="space-y-6">
      <nav aria-label="نوع مقدم الخدمة" className="flex flex-wrap gap-2">
        {TYPES.map((t) => {
          const on = t.value === type;
          return (
            <Link
              key={t.label}
              href={tabHref(t.value)}
              aria-current={on ? "page" : undefined}
              className={`${chip(on, "pill")} min-h-10 px-4`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      <FilterBar
        action="/discover"
        q={f.q}
        qPlaceholder="اسم المهندس أو الشركة أو المجال"
        selects={[
          { name: "specialty", label: "التخصص", value: f.specialty, options: specialties.map((s) => ({ value: s.slug, label: s.name })) },
          { name: "governorate", label: "المحافظة", value: f.governorate, options: governorates },
          { name: "experience", label: "الخبرة", value: f.experience, options: EXPERIENCE_RANGES.map((r) => ({ value: r.value, label: r.label })) },
        ]}
        checks={[
          { name: "verified", label: "موثّق فقط", checked: f.verified },
          { name: "accepting", label: "يستقبل الطلبات الآن", checked: f.accepting },
          ...(ratingFilter || f.rated ? [{ name: "rated", label: `تقييم 4 فأكثر (${MIN_RATINGS_FOR_FILTER} تقييمات على الأقل)`, checked: f.rated }] : []),
        ]}
        hidden={{ type, service: f.service }}
        resetHref={filtered ? (type ? `/discover?type=${type}` : "/discover") : undefined}
      />
      <p className="text-xs leading-6 text-muted">
        الخبرة: سنوات الخبرة كما أدخلها المهندس، وللشركات السنوات منذ التأسيس. الملفات التي لم تُدخل هذه المعلومة لا تظهر عند اختيار نطاق خبرة.
      </p>

      {found.results.length === 0 ? (
        <EmptyState
          title={filtered ? "لا نتائج مطابقة" : "لا يوجد مقدمو خدمة ظاهرون بعد"}
          action={
            filtered ? (
              <Link href={type ? `/discover?type=${type}` : "/discover"} className="inline-flex rounded-sm bg-gold px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-strong hover:text-white">
                مسح التصفية
              </Link>
            ) : (
              <Link href="/join" className="inline-flex rounded-sm bg-ies-gold px-5 py-2.5 text-sm font-semibold text-ies-charcoal hover:bg-ies-gold600 hover:text-ies-charcoal">
                انضم كمقدم خدمة
              </Link>
            )
          }
        >
          {filtered ? "جرّب تخفيف معايير التصفية." : "تظهر الملفات هنا بعد موافقة إدارة المنصة عليها."}
        </EmptyState>
      ) : (
        <>
          <p className="text-sm text-muted" aria-live="polite">
            {found.results.length} نتيجة
            {!type && ` (${found.results.filter((r) => r.providerKind === "engineer").length} مهندس · ${found.results.filter((r) => r.providerKind === "company").length} شركة أو مكتب)`}
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {found.results.map((r) =>
              r.providerKind === "engineer" ? (
                <ProviderCard key={`e-${r.slug}`} p={engineerCard(r, { kindLabel: !type })} />
              ) : (
                <ProviderCard key={`c-${r.slug}`} p={companyCard(r, { kindLabel: !type })} />
              ),
            )}
          </div>
        </>
      )}

      <p className="border-t border-line pt-6 text-sm text-muted">
        تفضّل الصفحات المنفصلة؟{" "}
        <Link href="/engineers" className="font-semibold text-gold-ink underline underline-offset-4">
          المهندسون
        </Link>{" "}
        ·{" "}
        <Link href="/companies" className="font-semibold text-gold-ink underline underline-offset-4">
          الشركات والمكاتب
        </Link>
      </p>
    </div>
  );
}
