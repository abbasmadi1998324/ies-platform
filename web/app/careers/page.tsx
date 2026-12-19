import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { BadgeCheck, Briefcase, Building2, GraduationCap, Laptop, Megaphone, Plus, Search, ShieldCheck, Sparkles } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import JobCard from "@/components/jobs/JobCard";
import AutoForm from "@/components/jobs/AutoForm";
import { btn, chip, inputClass } from "@/components/ui/controls";
import { getCurrentUser } from "@/lib/auth/session";
import { governorates } from "@/lib/data/request-fields";
import { EXPERIENCE_AR, EXPERIENCE_LEVELS, JOB_TYPE_AR, JOB_TYPES, WORK_MODE_AR, WORK_MODES } from "@/lib/jobs/core";
import { PAGE_SIZE, activeSpecialties, listOpenJobs, openStats, parseFilters, type JobFilters } from "@/lib/jobs/server";

export const metadata: Metadata = {
  title: "وظائف هندسية في العراق — مهندس مدني ومعماري وكهربائي وميكانيك",
  description: "أحدث الوظائف الهندسية في العراق من الشركات والمكاتب الهندسية والمقاولين: دوام كامل وجزئي وتدريب لحديثي التخرج. قدّم مباشرة عبر واتساب أو البريد، ومجاناً.",
  alternates: { canonical: "/careers" },
};

/** صفحة الوظائف العامة: بحث وتصفية من الرابط (قابل للمشاركة والفهرسة) */
export default function CareersPage({ searchParams }: PageProps<"/careers">) {
  return (
    <>
      <PageHeader
        title="وظائف هندسية في العراق"
        description="فرص عمل في الشركات والمكاتب الهندسية والمقاولات، وتدريب لحديثي التخرج — التقديم مباشرة على واتساب أو البريد، ومجاناً."
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الوظائف" }]}
      />
      <Suspense fallback={<Loading />}>
        <Body searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const href = (f: JobFilters, patch: Partial<JobFilters>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...f, page: undefined, ...patch })) if (v !== undefined && v !== "" && !(k === "page" && v === 1)) p.set(k, String(v));
  const s = p.toString();
  return s ? `/careers?${s}` : "/careers";
};

async function Body({ searchParams }: { searchParams: PageProps<"/careers">["searchParams"] }) {
  const f = parseFilters(await searchParams);
  const [{ rows, total }, stats, specs, user] = await Promise.all([listOpenJobs(f), openStats(), activeSpecialties(), getCurrentUser()]);
  const filtered = !!(f.q || f.gov || f.spec || f.type || f.exp || f.mode);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const quick = [
    { label: "حديثو التخرج", icon: GraduationCap, patch: { exp: f.exp === "fresh" ? undefined : "fresh" }, on: f.exp === "fresh" },
    { label: "تدريب", icon: Sparkles, patch: { type: f.type === "internship" ? undefined : "internship" }, on: f.type === "internship" },
    { label: "عن بعد", icon: Laptop, patch: { mode: f.mode === "remote" ? undefined : "remote" }, on: f.mode === "remote" },
  ];

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
      {/* شريط الأرقام والدعوة للنشر */}
      <div className="flex flex-col gap-4 rounded-xl bg-heading p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex flex-wrap gap-6">
          <p>
            <span className="block font-head text-3xl font-bold">{stats.jobs.toLocaleString("en-US")}</span>
            <span className="text-sm text-white/75">وظيفة مفتوحة</span>
          </p>
          <p>
            <span className="block font-head text-3xl font-bold">{stats.orgs.toLocaleString("en-US")}</span>
            <span className="text-sm text-white/75">جهة معلنة</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/careers/new" className={btn.gold}>
            <Plus aria-hidden className="size-4" /> انشر وظيفة مجاناً
          </Link>
          {user?.phone && (
            <Link href="/careers/mine" className={btn.onDeep}>
              <Megaphone aria-hidden className="size-4" /> إعلاناتي
            </Link>
          )}
        </div>
      </div>

      {/* البحث والتصفية (GET) */}
      <AutoForm action="/careers" className="ies-card mt-6 space-y-4 p-5" role="search" aria-label="بحث في الوظائف">
        <div className="flex gap-2">
          <label className="relative flex-1">
            <span className="sr-only">ابحث</span>
            <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input name="q" defaultValue={f.q} className={`${inputClass()} ps-9`} placeholder="المسمى أو الشركة: مهندس مدني، أوتوكاد، إشراف…" />
          </label>
          <button type="submit" className={btn.primary}>
            بحث
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Select name="gov" label="المحافظة" value={f.gov} options={governorates.map((g) => [g.value, g.label])} />
          <Select name="spec" label="التخصص" value={f.spec} options={specs.map((s) => [s.slug, s.name])} />
          <Select name="type" label="نوع الوظيفة" value={f.type} options={JOB_TYPES.map((t) => [t, JOB_TYPE_AR[t]])} />
          <Select name="exp" label="الخبرة" value={f.exp} options={EXPERIENCE_LEVELS.filter((e) => e !== "any").map((e) => [e, EXPERIENCE_AR[e]])} />
          <Select name="mode" label="طريقة العمل" value={f.mode} options={WORK_MODES.map((m) => [m, WORK_MODE_AR[m]])} />
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
          {quick.map((q) => (
            <Link key={q.label} href={href(f, q.patch)} className={chip(q.on, "pill")} aria-pressed={q.on}>
              <q.icon aria-hidden className="size-4" /> {q.label}
            </Link>
          ))}
          {filtered && (
            <Link href="/careers" className="ms-auto text-sm font-semibold text-primary hover:underline">
              مسح الفلاتر
            </Link>
          )}
        </div>
      </AutoForm>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_300px]">
        <section aria-labelledby="results-title" className="min-w-0">
          <h2 id="results-title" className="mb-4 text-sm font-semibold text-muted">
            {filtered ? `${total.toLocaleString("en-US")} نتيجة` : "أحدث الوظائف"}
          </h2>
          {rows.length ? (
            <ul className="space-y-3">
              {rows.map((j) => (
                <li key={j.id}>
                  <JobCard j={j} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-xl border border-dashed border-line bg-surface-2 px-6 py-14 text-center">
              <Briefcase aria-hidden className="mx-auto size-10 text-muted" strokeWidth={1.4} />
              <p className="mt-4 font-head text-lg font-bold text-heading">{filtered ? "ما لگينا وظائف بهذي الفلاتر" : "كن أول جهة تنشر وظيفة هنا"}</p>
              <p className="mt-2 text-sm text-muted">{filtered ? "جرّب محافظة أخرى أو امسح بعض الفلاتر." : "النشر مجاني، ويصل إعلانك للمهندسين مباشرة."}</p>
              <Link href={filtered ? "/careers" : "/careers/new"} className={`${btn.primary} mt-5`}>
                {filtered ? "عرض كل الوظائف" : "انشر وظيفة مجاناً"}
              </Link>
            </div>
          )}

          {pages > 1 && (
            <nav className="mt-6 flex items-center justify-between" aria-label="الصفحات">
              {(f.page ?? 1) > 1 ? (
                <Link href={href(f, { page: (f.page ?? 1) - 1 })} className={btn.outline} rel="prev">
                  السابق
                </Link>
              ) : (
                <span />
              )}
              <span className="text-sm text-muted">
                صفحة {f.page ?? 1} من {pages}
              </span>
              {(f.page ?? 1) < pages ? (
                <Link href={href(f, { page: (f.page ?? 1) + 1 })} className={btn.outline} rel="next">
                  التالي
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </section>

        <aside className="space-y-4">
          <div className="ies-card p-5">
            <h2 className="flex items-center gap-2 font-semibold text-heading">
              <Building2 aria-hidden className="size-5 text-primary" /> لأصحاب الشركات والمكاتب
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-charcoal">
              {["النشر مجاني بالكامل", "المتقدمون يراسلونك على واتساب مباشرة", "الإعلان يظهر في بحث Google للوظائف", "إحصائيات المشاهدات والتقديم"].map((x) => (
                <li key={x} className="flex gap-2">
                  <BadgeCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-ok" />
                  {x}
                </li>
              ))}
            </ul>
            <Link href="/careers/new" className={`${btn.secondary} mt-4 w-full`}>
              انشر وظيفة
            </Link>
          </div>
          <div className="rounded-lg border border-warn/25 bg-warn-soft p-5">
            <h2 className="flex items-center gap-2 font-semibold text-heading">
              <ShieldCheck aria-hidden className="size-5 text-warn" /> نصيحة للمتقدمين
            </h2>
            <p className="mt-2 text-sm leading-7 text-charcoal">
              لا تدفع أي مبلغ مقابل التقديم أو التوظيف. أي إعلان يطلب فلوساً بلّغ عنه من صفحته، وراح نوقفه.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Select({ name, label, value, options }: { name: string; label: string; value?: string; options: [string, string][] }) {
  return (
    <label className="block">
      <span className="sr-only">{label}</span>
      <select name={name} defaultValue={value ?? ""} className={inputClass()}>
        <option value="">{label}: الكل</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}
