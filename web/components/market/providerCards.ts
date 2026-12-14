import { initialsOf, type ProviderCardData } from "@/components/market/bits";
import { COMPANY_KINDS } from "@/lib/market/providers";

/**
 * بناء بيانات بطاقة مقدم الخدمة (خادمي فقط) من نتائج البحث العامة (lib/market/providers) — مكان واحد لكل الصفحات.
 * لا قيم مفترضة: ما ليس موجوداً لا يظهر.
 */
type Rating = { average: number; count: number } | null;

export function engineerCard(
  e: { slug: string; name: string; title: string; specialty: string | null; governorate: string | null; city: string | null; status: string; completed: number; remote: boolean; onsite: boolean; yearsExperience?: number | null; accepting?: boolean; rating?: Rating },
  opts: { kindLabel?: boolean } = {},
): ProviderCardData {
  return {
    href: `/engineers/${e.slug}`,
    name: e.name,
    // في الاكتشاف الموحّد يظهر النوع «مهندس مستقل» فلا داعي لتكرار «مهندس» احتياطياً
    subtitle: e.title || e.specialty || (opts.kindLabel ? "" : "مهندس"),
    place: [e.governorate, e.city].filter(Boolean).join("، ") || null,
    verified: e.status === "verified",
    completed: e.completed,
    initials: initialsOf(e.name),
    tags: [e.specialty ?? "", e.remote ? "عن بُعد" : "", e.onsite ? "ميداني" : ""].filter(Boolean),
    rating: e.rating ?? null,
    accepting: e.accepting,
    experience: e.yearsExperience != null ? `${e.yearsExperience} سنة خبرة` : null,
    kindLabel: opts.kindLabel ? "مهندس مستقل" : undefined,
  };
}

export function companyCard(
  c: { slug: string; name: string; kind: string; governorate: string | null; city: string | null; status: string; completed: number; foundedYear?: number | null; accepting?: boolean; rating?: Rating },
  _opts: { kindLabel?: boolean } = {},
): ProviderCardData {
  void _opts;
  const kind = COMPANY_KINDS[c.kind] ?? "شركة";
  return {
    href: `/companies/${c.slug}`,
    name: c.name,
    subtitle: kind,
    place: [c.governorate, c.city].filter(Boolean).join("، ") || null,
    verified: c.status === "verified",
    completed: c.completed,
    initials: initialsOf(c.name),
    tags: [],
    rating: c.rating ?? null,
    accepting: c.accepting,
    experience: c.foundedYear ? `تأسست ${c.foundedYear}` : null,
    // نوع الجهة ظاهر أصلاً في السطر الفرعي (مكتب هندسي، شركة مقاولات...)
    kindLabel: undefined,
  };
}
