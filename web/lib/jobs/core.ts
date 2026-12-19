
/**
 * منطق قسم الوظائف الصافي (بلا قاعدة بيانات): الأسماء العربية، التحقق من الإعلان، رقم واتساب، روابط التقديم، الانتهاء، وبيانات Google Jobs.
 */

/** القيم المسموحة (تطابق قيود الجدول في ترحيل 0017) */
export const JOB_STATUSES = ["pending", "published", "rejected", "closed"] as const;
export const JOB_TYPES = ["full_time", "part_time", "contract", "internship"] as const;
export const WORK_MODES = ["onsite", "remote", "hybrid"] as const;
export const EXPERIENCE_LEVELS = ["fresh", "junior", "mid", "senior", "any"] as const;

export type JobType = (typeof JOB_TYPES)[number];
export type WorkMode = (typeof WORK_MODES)[number];
export type Experience = (typeof EXPERIENCE_LEVELS)[number];

export const JOB_TYPE_AR: Record<JobType, string> = { full_time: "دوام كامل", part_time: "دوام جزئي", contract: "عقد أو مشروع", internship: "تدريب" };
export const WORK_MODE_AR: Record<WorkMode, string> = { onsite: "في الموقع أو المكتب", remote: "عن بعد", hybrid: "مختلط" };
export const EXPERIENCE_AR: Record<Experience, string> = { fresh: "حديث التخرج", junior: "1–3 سنوات", mid: "3–7 سنوات", senior: "أكثر من 7 سنوات", any: "أي خبرة" };
export const STATUS_AR: Record<string, string> = { pending: "بانتظار المراجعة", published: "منشور", rejected: "مرفوض", closed: "مغلق", expired: "منتهي" };

export const REPORT_REASONS = { fake: "إعلان وهمي أو احتيال", payment: "يطلب دفع مبلغ للتقديم", wrong: "معلومات غير صحيحة", offensive: "محتوى مسيء أو مخالف", other: "سبب آخر" } as const;
export type ReportReason = keyof typeof REPORT_REASONS;

/** الشركة «موثّقة» إذا كانت حالتها في السوق verified أو active */
export const isVerifiedCompany = (status: string | null | undefined) => status === "verified" || status === "active";

/** مدة الإعلان بالأيام (ويُجدد بالمدة نفسها) */
export const JOB_DAYS = 30;
/** حدود الحقول */
export const LIMITS = { title: 120, orgName: 120, city: 80, description: 5000, requirements: 3000, benefits: 2000, positions: 100, salary: 100_000_000 };
/** إعلانات جديدة لكل حساب في اليوم */
export const JOBS_PER_DAY = 5;

/** يحوّل رقم واتساب عراقي إلى الصيغة الدولية 9647xxxxxxxxx، أو null إن لم يكن صالحاً */
export function normalizeWhatsapp(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const d = raw.replace(/[^\d+]/g, "").replace(/^\+/, "").replace(/^00/, "");
  const m = d.match(/^(?:964|0)?(7\d{9})$/);
  return m ? `964${m[1]}` : null;
}

/** عرض الرقم بالشكل المحلي 07xx xxx xxxx */
export const displayPhone = (intl: string) => {
  const local = `0${intl.replace(/^964/, "")}`;
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
};

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 254;

export type JobInput = {
  orgName: string;
  companyId: string | null;
  title: string;
  specialtyId: string | null;
  governorate: string;
  city: string;
  workMode: WorkMode;
  jobType: JobType;
  experience: Experience;
  positions: number;
  salaryMin: number | null;
  salaryMax: number | null;
  description: string;
  requirements: string;
  benefits: string;
  applyWhatsapp: string;
  applyEmail: string;
};

export const EMPTY_JOB: JobInput = {
  orgName: "",
  companyId: null,
  title: "",
  specialtyId: null,
  governorate: "",
  city: "",
  workMode: "onsite",
  jobType: "full_time",
  experience: "any",
  positions: 1,
  salaryMin: null,
  salaryMax: null,
  description: "",
  requirements: "",
  benefits: "",
  applyWhatsapp: "",
  applyEmail: "",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = (s: unknown, max: number) =>
  String(s ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
const money = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Math.round(Number(String(v).replace(/[^\d.]/g, "")));
  return Number.isFinite(n) && n > 0 ? Math.min(n, LIMITS.salary) : null;
};

export type JobErrors = Partial<Record<keyof JobInput, string>>;
/** الإعلان بعد التنظيف: قنوات التقديم null إذا لم تُذكر */
export type JobClean = Omit<JobInput, "applyWhatsapp" | "applyEmail"> & { applyWhatsapp: string | null; applyEmail: string | null };

/** ينظّف الإعلان ويتحقق منه؛ الأخطاء برسائل عربية لكل حقل */
export function validateJob(raw: Partial<Record<keyof JobInput, unknown>>, governorates: string[]): { value: JobClean; errors: JobErrors } {
  const errors: JobErrors = {};
  const pick = <T extends string>(v: unknown, list: readonly T[], d: T) => (list.includes(v as T) ? (v as T) : d);
  const wa = clean(raw.applyWhatsapp, 30);
  const em = clean(raw.applyEmail, 254).toLowerCase();
  const value = {
    orgName: clean(raw.orgName, LIMITS.orgName),
    companyId: typeof raw.companyId === "string" && UUID.test(raw.companyId) ? raw.companyId : null,
    title: clean(raw.title, LIMITS.title),
    specialtyId: typeof raw.specialtyId === "string" && UUID.test(raw.specialtyId) ? raw.specialtyId : null,
    governorate: clean(raw.governorate, 40),
    city: clean(raw.city, LIMITS.city),
    workMode: pick(raw.workMode, WORK_MODES, "onsite"),
    jobType: pick(raw.jobType, JOB_TYPES, "full_time"),
    experience: pick(raw.experience, EXPERIENCE_LEVELS, "any"),
    positions: Math.min(LIMITS.positions, Math.max(1, Math.round(Number(raw.positions) || 1))),
    salaryMin: money(raw.salaryMin),
    salaryMax: money(raw.salaryMax),
    description: clean(raw.description, LIMITS.description),
    requirements: clean(raw.requirements, LIMITS.requirements),
    benefits: clean(raw.benefits, LIMITS.benefits),
    applyWhatsapp: wa ? normalizeWhatsapp(wa) : null,
    applyEmail: em || null,
  };
  if (value.orgName.length < 2) errors.orgName = "اكتب اسم الشركة أو المكتب.";
  if (value.title.length < 4) errors.title = "اكتب المسمى الوظيفي (مثال: مهندس مدني موقع).";
  if (!governorates.includes(value.governorate)) errors.governorate = "اختر المحافظة.";
  if (value.description.length < 40) errors.description = "اكتب وصفاً للوظيفة لا يقل عن سطرين (المهام وطبيعة العمل).";
  if (wa && !value.applyWhatsapp) errors.applyWhatsapp = "رقم واتساب عراقي غير صحيح (مثال: 07701234567).";
  if (em && !isEmail(em)) errors.applyEmail = "البريد الإلكتروني غير صحيح.";
  if (!wa && !em) errors.applyWhatsapp = "أضف رقم واتساب أو بريداً للتقديم (أحدهما على الأقل).";
  if (value.salaryMin && value.salaryMax && value.salaryMin > value.salaryMax) errors.salaryMax = "الحد الأعلى للراتب أقل من الأدنى.";
  if (/(رسوم|ادفع|دفع مبلغ|تحويل مبلغ).{0,20}(تقديم|تسجيل|توظيف)/.test(`${value.description} ${value.requirements}`))
    errors.description = "لا يُسمح بطلب أي مبلغ من المتقدمين.";
  return { value, errors };
}

/** معرّف قصير للرابط: j-xxxxxxxx */
export function newSlug() {
  const a = "abcdefghjkmnpqrstuvwxyz23456789";
  let s = "";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  for (const b of bytes) s += a[b % a.length];
  return `j-${s}`;
}

/** الحالة الظاهرة: المنشور الذي مضى تاريخ انتهائه «منتهي» */
export function visibleStatus(j: { status: string; expiresAt: Date | string | null }, now = new Date()): string {
  if (j.status === "published" && j.expiresAt && new Date(j.expiresAt) < now) return "expired";
  return j.status;
}

export const isNewJob = (publishedAt: Date | string | null, now = new Date()) => !!publishedAt && now.getTime() - new Date(publishedAt).getTime() < 3 * 864e5;

/** «قبل 3 أيام» */
export function ago(d: Date | string | null, now = new Date()): string {
  if (!d) return "";
  const m = Math.max(0, Math.round((now.getTime() - new Date(d).getTime()) / 60000));
  if (m < 60) return m <= 1 ? "الآن" : `قبل ${m} دقيقة`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? "قبل ساعة" : h === 2 ? "قبل ساعتين" : `قبل ${h} ساعات`;
  const days = Math.round(h / 24);
  if (days === 1) return "أمس";
  if (days === 2) return "قبل يومين";
  if (days < 11) return `قبل ${days} أيام`;
  if (days < 31) return `قبل ${days} يوماً`;
  return new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { dateStyle: "medium" }).format(new Date(d));
}

export function salaryText(min: number | null, max: number | null): string | null {
  const f = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 2 })} مليون` : `${Math.round(n / 1000).toLocaleString("en-US")} ألف`);
  if (min && max) return min === max ? `${f(min)} دينار شهرياً` : `${f(min)} – ${f(max)} دينار شهرياً`;
  if (min) return `من ${f(min)} دينار شهرياً`;
  if (max) return `حتى ${f(max)} دينار شهرياً`;
  return null;
}

/** رسالة واتساب جاهزة للمتقدّم */
export function applyMessage(title: string, org: string) {
  return `مرحباً، أرغب بالتقديم على وظيفة «${title}» لدى ${org} المنشورة في منصة الحلول الهندسية المتكاملة IES.\n\nالاسم:\nالتخصص:\nسنوات الخبرة:\n\nسأرسل سيرتي الذاتية هنا.`;
}
export const whatsappLink = (num: string, title: string, org: string) => `https://wa.me/${num}?text=${encodeURIComponent(applyMessage(title, org))}`;
export const emailLink = (email: string, title: string, org: string) =>
  `mailto:${email}?subject=${encodeURIComponent(`التقديم على وظيفة: ${title}`)}&body=${encodeURIComponent(applyMessage(title, org).replace("سأرسل سيرتي الذاتية هنا.", "مرفق سيرتي الذاتية."))}`;

const EMPLOYMENT: Record<JobType, string> = { full_time: "FULL_TIME", part_time: "PART_TIME", contract: "CONTRACTOR", internship: "INTERN" };

/** بيانات JobPosting لمحرك Google (تظهر الوظيفة في «وظائف Google») */
export function jobPostingLd(j: {
  title: string;
  description: string;
  requirements: string;
  benefits: string;
  orgName: string;
  governorate: string;
  city: string | null;
  workMode: string;
  jobType: string;
  salaryMin: number | null;
  salaryMax: number | null;
  publishedAt: Date | string | null;
  expiresAt: Date | string | null;
  positions: number;
  url: string;
  orgUrl?: string | null;
}) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = [esc(j.description), j.requirements && `<p><strong>المتطلبات</strong></p>${esc(j.requirements)}`, j.benefits && `<p><strong>المزايا</strong></p>${esc(j.benefits)}`]
    .filter(Boolean)
    .join("")
    .replace(/\n/g, "<br>");
  const ld: Record<string, unknown> = {
    "@context": "https://schema.org/",
    "@type": "JobPosting",
    title: j.title,
    description: html,
    datePosted: j.publishedAt ? new Date(j.publishedAt).toISOString() : undefined,
    validThrough: j.expiresAt ? new Date(j.expiresAt).toISOString() : undefined,
    employmentType: EMPLOYMENT[j.jobType as JobType] ?? "OTHER",
    totalJobOpenings: j.positions,
    hiringOrganization: { "@type": "Organization", name: j.orgName, ...(j.orgUrl ? { sameAs: j.orgUrl } : {}) },
    jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: j.city || j.governorate, addressRegion: j.governorate, addressCountry: "IQ" } },
    directApply: false,
    url: j.url,
  };
  if (j.workMode === "remote") {
    ld.jobLocationType = "TELECOMMUTE";
    ld.applicantLocationRequirements = { "@type": "Country", name: "Iraq" };
  }
  if (j.salaryMin || j.salaryMax)
    ld.baseSalary = {
      "@type": "MonetaryAmount",
      currency: "IQD",
      value: { "@type": "QuantitativeValue", ...(j.salaryMin ? { minValue: j.salaryMin } : {}), ...(j.salaryMax ? { maxValue: j.salaryMax } : {}), unitText: "MONTH" },
    };
  // JSON داخل <script>: منع إغلاق الوسم
  return JSON.stringify(ld).replace(/</g, "\\u003c");
}
