import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, BadgeCheck, Banknote, Briefcase, CalendarClock, CheckCircle2, Clock, Eye, Mail, MapPin, MessageCircle, Pencil, ShieldCheck, Users } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import JobCard, { Meta, OrgAvatar } from "@/components/jobs/JobCard";
import RichText from "@/components/jobs/RichText";
import ApplyButtons from "@/components/jobs/ApplyButtons";
import ReportJob from "@/components/jobs/ReportJob";
import OwnerJobActions from "@/components/jobs/OwnerJobActions";
import { btn } from "@/components/ui/controls";
import { getCurrentUser } from "@/lib/auth/session";
import { EXPERIENCE_AR, JOB_TYPE_AR, STATUS_AR, WORK_MODE_AR, ago, isVerifiedCompany, jobPostingLd, salaryText, visibleStatus, type Experience, type JobType, type WorkMode } from "@/lib/jobs/core";
import { canManage, getJob, similarJobs } from "@/lib/jobs/server";

export async function generateMetadata({ params }: PageProps<"/careers/[slug]">): Promise<Metadata> {
  const j = await getJob((await params).slug).catch(() => null);
  if (!j || j.status !== "published") return { title: "وظيفة", robots: { index: false } };
  return {
    title: `${j.title} — ${j.orgName} | وظائف ${j.governorate}`,
    description: `${j.title} لدى ${j.orgName} في ${j.governorate}. ${JOB_TYPE_AR[j.jobType as JobType]}، ${EXPERIENCE_AR[j.experience as Experience]}. قدّم مباشرة عبر واتساب أو البريد.`,
    alternates: { canonical: `/careers/${j.slug}` },
  };
}

export default function JobPage({ params, searchParams }: PageProps<"/careers/[slug]">) {
  return (
    <Suspense fallback={<Loading />}>
      <View params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function View({ params, searchParams }: PageProps<"/careers/[slug]">) {
  const { slug } = await params;
  const posted = (await searchParams).posted;
  const [j, user] = await Promise.all([getJob(slug), getCurrentUser()]);
  if (!j) notFound();
  const owner = canManage(user, j);
  const status = visibleStatus(j);
  if (status !== "published" && status !== "expired" && !owner) notFound();
  const open = status === "published";
  const verified = isVerifiedCompany(j.companyStatus);
  const salary = salaryText(j.salaryMin, j.salaryMax);
  const similar = open ? await similarJobs(j) : [];
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://iesiraq.com").replace(/\/$/, "");

  return (
    <>
      {open && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jobPostingLd({ ...j, url: `${site}/careers/${j.slug}`, orgUrl: j.companySlug ? `${site}/companies/${j.companySlug}` : null }),
          }}
        />
      )}
      <PageHeader
        title={j.title}
        description={
          <span className="flex flex-wrap items-center gap-1.5">
            {j.orgName}
            {verified && (
              <span className="inline-flex items-center gap-0.5 text-sm font-medium text-primary">
                <BadgeCheck aria-hidden className="size-4" /> موثّقة
              </span>
            )}
            <span className="text-muted">· {ago(j.publishedAt ?? j.createdAt)}</span>
          </span>
        }
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الوظائف", href: "/careers" }, { label: j.title }]}
      />
      <div className="mx-auto max-w-6xl space-y-6 px-5 py-8 sm:px-6">
        {posted && owner && (
          <div role="status" className="flex gap-3 rounded-lg border border-ok/25 bg-ok-soft p-4 text-sm text-charcoal">
            <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-ok" />
            {posted === "published" ? "نُشر إعلانك وهو ظاهر للمهندسين الآن. شاركه على واتساب ليصل أسرع." : "استلمنا إعلانك، وسيُنشر بعد مراجعته خلال 24 ساعة. يصلك إشعار عند النشر."}
          </div>
        )}
        {owner && status !== "published" && !posted && (
          <div role="note" className="flex gap-3 rounded-lg border border-warn/25 bg-warn-soft p-4 text-sm text-charcoal">
            <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-warn" />
            <span>
              حالة الإعلان: <strong>{STATUS_AR[status]}</strong>
              {j.statusNote ? ` — ${j.statusNote}` : ""}. هذه الصفحة ظاهرة لك فقط{status === "expired" ? " حتى تجدده" : ""}.
            </span>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0 space-y-6">
            <section className="ies-card p-6">
              <div className="flex gap-4">
                <OrgAvatar name={j.orgName} size="lg" />
                <div className="min-w-0">
                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                    <Meta icon={MapPin}>
                      {j.governorate}
                      {j.city ? ` · ${j.city}` : ""}
                    </Meta>
                    <Meta icon={Briefcase}>{JOB_TYPE_AR[j.jobType as JobType]}</Meta>
                    <Meta icon={Clock}>{EXPERIENCE_AR[j.experience as Experience]}</Meta>
                    <Meta icon={Users}>{j.positions > 1 ? `${j.positions} شواغر` : "شاغر واحد"}</Meta>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-charcoal">{WORK_MODE_AR[j.workMode as WorkMode]}</span>
                    {j.specialty && <span className="rounded-full bg-sky px-2.5 py-0.5 text-xs font-medium text-primary">{j.specialty}</span>}
                    {salary && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-beige-soft px-2.5 py-0.5 text-xs font-semibold text-accent-text">
                        <Banknote aria-hidden className="size-3.5" /> {salary}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </section>

            <section className="ies-card p-6" aria-labelledby="d-title">
              <h2 id="d-title" className="font-head text-lg font-bold text-heading">
                عن الوظيفة
              </h2>
              <RichText text={j.description} className="mt-3" />
              {j.requirements && (
                <>
                  <h2 className="mt-7 font-head text-lg font-bold text-heading">المتطلبات</h2>
                  <RichText text={j.requirements} className="mt-3" />
                </>
              )}
              {j.benefits && (
                <>
                  <h2 className="mt-7 font-head text-lg font-bold text-heading">المزايا</h2>
                  <RichText text={j.benefits} className="mt-3" />
                </>
              )}
            </section>

            {similar.length > 0 && (
              <section aria-labelledby="sim-title">
                <h2 id="sim-title" className="mb-3 font-head text-lg font-bold text-heading">
                  وظائف مشابهة
                </h2>
                <ul className="space-y-3">
                  {similar.map((s) => (
                    <li key={s.id}>
                      <JobCard j={s} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <div className="ies-card p-5">
              <h2 className="mb-4 font-head text-lg font-bold text-heading">التقديم على الوظيفة</h2>
              <ApplyButtons slug={j.slug} title={j.title} org={j.orgName} whatsapp={j.applyWhatsapp} email={j.applyEmail} open={open} />
              {j.expiresAt && (
                <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted">
                  <CalendarClock aria-hidden className="size-3.5" />
                  {open ? "آخر موعد للتقديم" : "انتهى في"} {new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { dateStyle: "medium" }).format(j.expiresAt)}
                </p>
              )}
            </div>

            {owner && (
              <div className="ies-card p-5">
                <h2 className="font-semibold text-heading">إدارة الإعلان</h2>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <Stat icon={Eye} k="مشاهدة" v={j.views} />
                  <Stat icon={MessageCircle} k="واتساب" v={j.whatsappClicks} />
                  <Stat icon={Mail} k="بريد" v={j.emailClicks} />
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href={`/careers/${j.slug}/edit`} className={btn.outline}>
                    <Pencil aria-hidden className="size-4" /> تعديل
                  </Link>
                  <OwnerJobActions slug={j.slug} status={status} />
                </div>
              </div>
            )}

            <div className="rounded-lg border border-line bg-surface-2 p-5 text-sm leading-7 text-charcoal">
              <p className="flex items-center gap-2 font-semibold text-heading">
                <ShieldCheck aria-hidden className="size-5 text-ok" /> قدّم بأمان
              </p>
              <p className="mt-1">لا تدفع أي مبلغ مقابل التقديم أو التوظيف، ولا ترسل صور مستمسكاتك قبل المقابلة.</p>
              {open && !owner && (
                <div className="mt-3 border-t border-line pt-3">
                  <ReportJob slug={j.slug} />
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}

function Stat({ icon: Icon, k, v }: { icon: typeof Eye; k: string; v: number }) {
  return (
    <div className="rounded-md bg-surface-2 p-2">
      <dd className="font-head text-xl font-bold text-heading">{v.toLocaleString("en-US")}</dd>
      <dt className="flex items-center justify-center gap-1 text-xs text-muted">
        <Icon aria-hidden className="size-3" /> {k}
      </dt>
    </div>
  );
}
