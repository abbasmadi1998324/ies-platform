/**
 * الباقات (مجاني / مسجّل / مدفوع) — إعدادات قابلة للتغيير من الإدارة (platform_settings: "tools.tiers")
 * بدون بوابة دفع. «مدفوع» يُمنح يدوياً من الإدارة لحسابات معينة (tool_paid_grants) بتاريخ انتهاء اختياري.
 * المستخدم الذي لا يملك الباقة المطلوبة لا يرى زر الميزة أصلاً (لا أزرار لا تعمل).
 */

export type Tier = "free" | "registered" | "paid";

export const TIER_LABELS: Record<Tier, string> = { free: "مجاني", registered: "للمسجّلين", paid: "مدفوع" };
const RANK: Record<Tier, number> = { free: 0, registered: 1, paid: 2 };

/** الميزات التي لها باقة، والافتراضي من جدول الأدوات في المواصفة */
export const TOOL_FEATURES = {
  "rebar.bbs": { label: "حاسبة الحديد: جدول التفريد وخطة القص", tier: "paid" },
  "finishes.pdf": { label: "حاسبة التشطيبات: تقرير PDF", tier: "registered" },
  "power.detailed": { label: "الطاقة الشمسية والمولدة: التقرير التفصيلي", tier: "registered" },
  "cost.details": { label: "تقدير الكلفة: التفصيل وجدول الدفعات", tier: "registered" },
  bids: { label: "مقارنة عروض المقاولين", tier: "paid" },
  payment: { label: "المستخلص", tier: "paid" },
  site: { label: "الموقع اليومي", tier: "paid" },
  schedule: { label: "الجدول الزمني للمشروع", tier: "paid" },
  checklists: { label: "قوائم الفحص والاستلام", tier: "paid" },
  "prices.export": { label: "مؤشر الأسعار: النشرة PDF وتصدير Excel", tier: "paid" },
  "prices.alerts": { label: "مؤشر الأسعار: تنبيهات الأسعار", tier: "paid" },
} as const satisfies Record<string, { label: string; tier: Tier }>;

export type ToolFeature = keyof typeof TOOL_FEATURES;
export type TierMap = Record<ToolFeature, Tier>;

export const DEFAULT_TIERS = Object.fromEntries(Object.entries(TOOL_FEATURES).map(([k, v]) => [k, v.tier])) as TierMap;

/** يدمج القيم المحفوظة مع الافتراضي (يتجاهل المفاتيح أو القيم غير المعروفة) */
export function mergeTiers(saved: unknown): TierMap {
  const out = { ...DEFAULT_TIERS };
  if (saved && typeof saved === "object") {
    for (const [k, v] of Object.entries(saved as Record<string, unknown>)) {
      if (k in out && (v === "free" || v === "registered" || v === "paid")) out[k as ToolFeature] = v;
    }
  }
  return out;
}

export const tierAllows = (have: Tier, need: Tier) => RANK[have] >= RANK[need];

export type GrantLike = { expiresAt: Date | null; revokedAt: Date | null };

/** المنحة سارية إذا لم تُلغَ ولم ينتهِ تاريخها */
export const grantActive = (g: GrantLike, now: Date) => !g.revokedAt && (!g.expiresAt || g.expiresAt.getTime() > now.getTime());

/** باقة المستخدم: الإدارة مدفوع دائماً، ومن له منحة سارية مدفوع، والمسجّل مسجّل، والزائر مجاني */
export function tierOf(user: { role: string } | null, grants: GrantLike[], now: Date): Tier {
  if (!user) return "free";
  if (user.role === "admin") return "paid";
  if (grants.some((g) => grantActive(g, now))) return "paid";
  return "registered";
}
