import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import PageHeader from "@/components/ui/PageHeader";
import AdminNav from "@/components/admin/AdminNav";
import Loading from "@/components/ui/Loading";
import Badge from "@/components/ui/Badge";
import AdminJobActions from "@/components/admin/AdminJobActions";
import RichText from "@/components/jobs/RichText";
import { requireUser } from "@/lib/auth/session";
import { REPORT_REASONS, STATUS_AR, ago, displayPhone, salaryText, visibleStatus, type ReportReason } from "@/lib/jobs/core";
import { adminJobCounts, adminJobs, jobReportsFor } from "@/lib/jobs/server";

export const metadata: Metadata = { title: "الوظائف | لوحة الإدارة", robots: { index: false } };

const TABS = [
  ["pending", "بانتظار المراجعة"],
  ["reported", "مُبلّغ عنها"],
  ["published", "المنشورة"],
  ["all", "الكل"],
] as const;
type Tab = (typeof TABS)[number][0];

export default function AdminJobsPage({ searchParams }: PageProps<"/admin/jobs">) {
  return (
    <>
      <PageHeader title="إعلانات الوظائف" crumbs={[{ label: "لوحة الإدارة", href: "/admin" }, { label: "الوظائف" }]} />
      <AdminNav current="/admin/jobs" />
      <div className="mx-auto max-w-5xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <Content searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/admin/jobs">["searchParams"] }) {
  await requireUser(["admin"], "/admin/jobs");
  const t = (await searchParams).tab;
  const tab: Tab = TABS.some(([k]) => k === t) ? (t as Tab) : "pending";
  const [rows, counts] = await Promise.all([adminJobs(tab), adminJobCounts()]);
  const reports = await jobReportsFor(rows.filter((r) => r.reports > 0).map((r) => r.id));
  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap gap-2" aria-label="تصفية الإعلانات">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/admin/jobs?tab=${k}`} aria-current={tab === k ? "page" : undefined} className={`rounded-full border px-4 py-2 text-sm ${tab === k ? "border-primary bg-tint font-semibold text-heading" : "border-line text-ink hover:bg-surface"}`}>
            {l}
            {k === "pending" && counts.pending > 0 && <span className="ms-1.5 rounded-full bg-warn px-1.5 text-xs text-white">{counts.pending}</span>}
            {k === "reported" && counts.reported > 0 && <span className="ms-1.5 rounded-full bg-danger px-1.5 text-xs text-white">{counts.reported}</span>}
          </Link>
        ))}
      </nav>
      {rows.length === 0 && <p className="rounded-lg border border-dashed border-line p-10 text-center text-sm text-muted">لا توجد إعلانات هنا.</p>}
      <ul className="space-y-4">
        {rows.map((j) => {
          const st = visibleStatus(j);
          const rs = reports.filter((r) => r.jobId === j.id);
          return (
            <li key={j.id} className="ies-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/careers/${j.slug}`} className="font-head text-lg font-bold text-heading hover:text-primary" target="_blank">
                    {j.title}
                  </Link>
                  <p className="text-sm text-muted">
                    {j.orgName}
                    {j.companySlug ? " (مرتبط بشركة في السوق)" : ""} · {j.governorate} · {ago(j.createdAt)}
                  </p>
                  <p className="text-xs text-muted">
                    المعلن: {j.ownerName ?? "—"} · <span dir="ltr">{j.ownerPhone}</span>
                    {j.applyWhatsapp ? ` · واتساب التقديم ${displayPhone(j.applyWhatsapp)}` : ""}
                    {j.applyEmail ? ` · ${j.applyEmail}` : ""}
                    {salaryText(j.salaryMin, j.salaryMax) ? ` · ${salaryText(j.salaryMin, j.salaryMax)}` : ""}
                  </p>
                </div>
                <div className="flex gap-2">
                  {j.reports > 0 && <Badge tone="danger">{j.reports} إبلاغ</Badge>}
                  <Badge tone={st === "published" ? "ok" : st === "pending" ? "warn" : "neutral"} dot>
                    {STATUS_AR[st]}
                  </Badge>
                </div>
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-primary">نص الإعلان</summary>
                <RichText text={[j.description, j.requirements, j.benefits].filter(Boolean).join("\n\n")} className="mt-2 text-sm" />
              </details>
              {rs.length > 0 && (
                <ul className="mt-3 space-y-1 rounded-md bg-danger-soft p-3 text-sm text-charcoal">
                  {rs.slice(0, 5).map((r) => (
                    <li key={r.id}>
                      {REPORT_REASONS[r.reason as ReportReason] ?? r.reason}
                      {r.note ? ` — ${r.note}` : ""} <span className="text-xs text-muted">({ago(r.createdAt)})</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 border-t border-line pt-4">
                <AdminJobActions id={j.id} status={j.status} reports={j.reports} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
