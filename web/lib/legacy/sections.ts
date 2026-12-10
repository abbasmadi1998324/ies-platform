/**
 * سجل الأقسام السابقة للمنصة (قبل التحول إلى سوق الخدمات الهندسية في كانون الأول 2026).
 * لا يُحذف أي قسم: الكود والجداول والبيانات باقية. الحالة تحدد ظهوره فقط:
 *  - tool:     يبقى فعالاً ويظهر في «الأدوات المساعدة».
 *  - archived: يختفي من التنقل والصفحة الرئيسية؛ مساراته تعمل لأصحاب الطلبات القائمة وللإدارة.
 *              acceptsNew = true يسمح بإنشاء طلبات جديدة مؤقتاً. أُغلقت أقسام فريق المنصة الأربعة بعد اكتمال مسار السوق
 *              (المرحلة التنظيمية الأولى): الطلبات القائمة ومسوداتها تبقى تعمل لأصحابها وللإدارة، ولا تُنشأ طلبات جديدة.
 * إعادة التفعيل: غيّر الحالة هنا فقط.
 */

export type LegacyState = "tool" | "archived" | "active";

export type LegacySection = {
  key: string;
  title: string;
  description: string;
  state: LegacyState;
  acceptsNew: boolean;
  href: string;
  /** القسم البديل في سوق الخدمات */
  replacement?: { label: string; href: string };
  tables: string[];
};

export const legacySections: LegacySection[] = [
  {
    key: "quantities-estimator",
    title: "حصر كميات بمخططات محدودة (أداة آلية)",
    description: "حصر تقديري من المخطط المعماري وفضاءاته مع مكتبة بيانات هندسية قابلة للتعديل.",
    state: "tool",
    acceptsNew: true,
    href: "/quantities",
    replacement: { label: "حصر الكميات والتكاليف بيد مهندس", href: "/services/quantity-surveying" },
    tables: ["takeoff_estimates", "takeoff_rates", "takeoff_rate_history", "takeoff_plans"],
  },
  {
    key: "contracts-builder",
    title: "منشئ مواصفات العقود",
    description: "إعداد مواصفات عقد مقاولة (هيكل، تشطيبات، تسليم مفتاح) بصيغة عراقية وملف PDF.",
    state: "tool",
    acceptsNew: true,
    href: "/contracts",
    tables: ["contracts", "contract_versions"],
  },
  {
    key: "team-quantities",
    title: "طلب حصر كميات بمخططات كاملة (عبر فريق المنصة)",
    description: "النموذج السابق: طلب يستلمه فريق المنصة ويُعدّ جدول الكميات.",
    state: "archived",
    acceptsNew: false,
    href: "/legacy/services/quantities",
    replacement: { label: "حصر الكميات والتكاليف", href: "/services/quantity-surveying" },
    tables: ["service_requests", "quantity_items"],
  },
  {
    key: "team-design-review",
    title: "مراجعة التصاميم (عبر فريق المنصة)",
    description: "النموذج السابق لمراجعة المخططات بملاحظات منظمة.",
    state: "archived",
    acceptsNew: false,
    href: "/legacy/services/design-review",
    replacement: { label: "مراجعة وتدقيق المخططات", href: "/services/plan-review" },
    tables: ["service_requests", "review_comments"],
  },
  {
    key: "team-design-request",
    title: "طلب التصميم الهندسي (عبر فريق المنصة)",
    description: "النموذج السابق لطلب التصميم بمراحل التصميم.",
    state: "archived",
    acceptsNew: false,
    href: "/legacy/services/design-request",
    replacement: { label: "التصميم المعماري", href: "/services/architectural-design" },
    tables: ["service_requests"],
  },
  {
    key: "team-tenders",
    title: "التندرات والعقود (عبر فريق المنصة)",
    description: "النموذج السابق لإعداد وثائق التندر.",
    state: "archived",
    acceptsNew: false,
    href: "/legacy/services/tenders",
    replacement: { label: "المقاولات والتنفيذ", href: "/services/contracting" },
    tables: ["service_requests", "contracts"],
  },
  {
    key: "plan-analysis",
    title: "محرك تحليل المخططات (قيد التطوير — معلّق)",
    description: "قراءة DWG/DXF/PDF واستخراج الجدران والفتحات والفضاءات. الكود في lib/plan وغير مربوط بعد.",
    state: "archived",
    acceptsNew: false,
    href: "/legacy",
    tables: [],
  },
];

/** خدمات النموذج السابق التي ما زالت تقبل طلبات جديدة (المسار /requests/new/[service]) */
export const LEGACY_SERVICE_KEYS: Record<string, string> = {
  quantities: "team-quantities",
  "design-review": "team-design-review",
  "design-request": "team-design-request",
  tenders: "team-tenders",
};

export function legacyAcceptsNew(serviceSlug: string) {
  const key = LEGACY_SERVICE_KEYS[serviceSlug];
  const s = legacySections.find((x) => x.key === key);
  return !s || s.acceptsNew;
}

/** القسم البديل في السوق لخدمة من النموذج السابق */
export function legacyReplacement(serviceSlug: string) {
  const s = legacySections.find((x) => x.key === LEGACY_SERVICE_KEYS[serviceSlug]);
  return s?.replacement ?? { label: "جميع الخدمات الهندسية", href: "/services" };
}

export const toolSections = () => legacySections.filter((s) => s.state === "tool");

/** طلب مكافئ في النموذج السابق (فريق المنصة) ما دام يقبل طلبات جديدة — مسار مؤقت حتى يُفعَّل الطلب عبر السوق */
const LEGACY_REQUEST_BY_CATEGORY: Record<string, string> = {
  "quantity-surveying": "quantities",
  "plan-review": "design-review",
  "architectural-design": "design-request",
  "structural-design": "design-request",
  "interior-design": "design-request",
  contracting: "tenders",
};

export function legacyRequestFor(categorySlug: string): { href: string; label: string } | null {
  const svc = LEGACY_REQUEST_BY_CATEGORY[categorySlug];
  if (!svc || !legacyAcceptsNew(svc)) return null;
  const s = legacySections.find((x) => x.key === LEGACY_SERVICE_KEYS[svc]);
  return { href: `/requests/new/${svc}`, label: s?.title ?? "طلب عبر فريق المنصة" };
}
