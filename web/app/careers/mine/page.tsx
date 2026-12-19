import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Eye, Mail, MessageCircle, Pencil, Plus } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import Badge, { type BadgeTone } from "@/components/ui/Badge";
import OwnerJobActions from "@/components/jobs/OwnerJobActions";
import { btn } from "@/components/ui/controls";
import { requireUser } from "@/lib/auth/session";
import { STATUS_AR, ago, visibleStatus } from "@/lib/jobs/core";
import { myJobs } from "@/lib/jobs/server";

export const metadata: Metadata = { title: "إعلاناتي — الوظائف", robots: { index: false } };

const TONE: Record<string, BadgeTone> = { published: "ok", pending: "warn", rejected: "danger", closed: "neutral", expired: "neutral" };

export default function MyJobsPage() {
  return (
    <>
      <PageHeader title="إعلانات الوظائف" description="تابع إعلاناتك، وعدد المشاهدات والمتقدمين، وجدّد أو أغلق أي إعلان." crumbs={[{ label: "الوظائف", href: "/careers" }, { label: "إعلاناتي" }]} />
      <Suspense fallback={<Loading />}>
        <View />
      </Suspense>
    </>
  );
}

async function View() {
  const user = await requireUser(undefined, "/careers/mine");
  const rows = await myJobs(user.id);
  return (
    <div className="mx-auto max-w-5xl space-y-4 px-5 py-8 sm:px-6">
      <div className="flex justify-end">
        <Link href="/careers/new" className={btn.primary}>
          <Plus aria-hidden className="size-4" /> وظيفة جديدة
        </Link>
      </div>
      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-surface-2 p-12 text-center">
          <p className="font-head text-lg font-bold text-heading">ما عندك إعلانات بعد</p>
          <p className="mt-1 text-sm text-muted">انشر أول وظيفة مجاناً خلال دقيقتين.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((j) => {
            const st = visibleStatus(j);
            return (
              <li key={j.id} className="ies-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/careers/${j.slug}`} className="font-head text-lg font-bold text-heading hover:text-primary">
                      {j.title}
                    </Link>
                    <p className="text-sm text-muted">
                      {j.orgName} · {j.governorate} · أُنشئ {ago(j.createdAt)}
                    </p>
                    {j.statusNote && (st === "rejected" || st === "pending" || st === "closed") && <p className="mt-2 rounded-md bg-surface-2 px-3 py-2 text-sm text-charcoal">ملاحظة الإدارة: {j.statusNote}</p>}
                  </div>
                  <Badge tone={TONE[st] ?? "neutral"} dot>
                    {STATUS_AR[st]}
                  </Badge>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                  <div className="flex gap-5 text-sm text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Eye aria-hidden className="size-4" /> {j.views.toLocaleString("en-US")} مشاهدة
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MessageCircle aria-hidden className="size-4" /> {j.whatsappClicks.toLocaleString("en-US")}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Mail aria-hidden className="size-4" /> {j.emailClicks.toLocaleString("en-US")}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/careers/${j.slug}/edit`} className={btn.outline}>
                      <Pencil aria-hidden className="size-4" /> تعديل
                    </Link>
                    <OwnerJobActions slug={j.slug} status={st} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
