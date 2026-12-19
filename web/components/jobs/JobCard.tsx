import Link from "next/link";
import { BadgeCheck, Banknote, Briefcase, Clock, MapPin, Users } from "lucide-react";
import { EXPERIENCE_AR, JOB_TYPE_AR, WORK_MODE_AR, ago, isNewJob, isVerifiedCompany, salaryText, type Experience, type JobType, type WorkMode } from "@/lib/jobs/core";

export type JobCardData = {
  slug: string;
  title: string;
  orgName: string;
  governorate: string;
  city: string | null;
  jobType: string;
  workMode: string;
  experience: string;
  positions: number;
  salaryMin: number | null;
  salaryMax: number | null;
  publishedAt: Date | null;
  companyStatus: string | null;
  specialty: string | null;
};

/** صورة رمزية للجهة: أول حرف بلون ثابت من اسمها */
export function OrgAvatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const palette = ["#0B2545", "#1D4E89", "#5B8BC4", "#A68A64", "#2F6B4F", "#7A4E6B"];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const letter = name.replace(/^(شركة|مكتب|مؤسسة|ال)\s*/u, "").trim().charAt(0) || name.charAt(0);
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-lg font-head font-bold text-white ${size === "lg" ? "size-16 text-2xl" : "size-12 text-lg"}`} style={{ background: palette[h % palette.length] }}>
      {letter}
    </span>
  );
}

export function Meta({ icon: Icon, children }: { icon: typeof MapPin; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-muted">
      <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.7} />
      {children}
    </span>
  );
}

export default function JobCard({ j }: { j: JobCardData }) {
  const verified = isVerifiedCompany(j.companyStatus);
  const salary = salaryText(j.salaryMin, j.salaryMax);
  return (
    <article className="group relative rounded-lg border border-line bg-card p-5 transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-[0_6px_24px_-12px_rgb(11_37_69/0.25)] sm:p-6">
      <div className="flex gap-4">
        <OrgAvatar name={j.orgName} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-head text-lg font-bold leading-7 text-heading">
              <Link href={`/careers/${j.slug}`} className="after:absolute after:inset-0 group-hover:text-primary">
                {j.title}
              </Link>
            </h3>
            {isNewJob(j.publishedAt) && <span className="rounded-full bg-ok-soft px-2 py-0.5 text-xs font-semibold text-ok">جديد</span>}
          </div>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-charcoal">
            {j.orgName}
            {verified && (
              <span className="inline-flex items-center gap-0.5 text-xs font-medium text-primary" title="شركة موثّقة في المنصة">
                <BadgeCheck aria-hidden className="size-4" /> موثّقة
              </span>
            )}
          </p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
            <Meta icon={MapPin}>
              {j.governorate}
              {j.city ? ` · ${j.city}` : ""}
              {j.workMode !== "onsite" ? ` · ${WORK_MODE_AR[j.workMode as WorkMode]}` : ""}
            </Meta>
            <Meta icon={Briefcase}>{JOB_TYPE_AR[j.jobType as JobType]}</Meta>
            <Meta icon={Clock}>{EXPERIENCE_AR[j.experience as Experience]}</Meta>
            {j.positions > 1 && <Meta icon={Users}>{j.positions} شواغر</Meta>}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {j.specialty && <span className="rounded-full bg-sky px-2.5 py-0.5 text-xs font-medium text-primary">{j.specialty}</span>}
              {salary && (
                <span className="inline-flex items-center gap-1 rounded-full bg-beige-soft px-2.5 py-0.5 text-xs font-semibold text-accent-text">
                  <Banknote aria-hidden className="size-3.5" />
                  {salary}
                </span>
              )}
            </div>
            <span className="text-xs text-muted">{ago(j.publishedAt)}</span>
          </div>
        </div>
      </div>
    </article>
  );
}
