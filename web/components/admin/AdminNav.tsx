import Link from "next/link";

/**
 * تنقل موحّد لأقسام لوحة الإدارة. السوق أولاً، ثم الأدوات، ثم المسار السابق (فريق المنصة) في قسم مستقل.
 * الصلاحية تُفحص في كل صفحة (requireUser(["admin"])) — هذا تنقل فقط.
 */
const SECTIONS = [
  { href: "/admin", label: "نظرة عامة" },
  { href: "/admin/market-requests", label: "طلبات السوق" },
  { href: "/admin/providers", label: "مقدمو الخدمة" },
  { href: "/admin/users", label: "المستخدمون" },
  { href: "/admin/disputes", label: "النزاعات والشكاوى" },
  { href: "/admin/settings", label: "الإعدادات" },
  { href: "/admin/takeoff-rates", label: "مكتبة حصر الكميات" },
  { href: "/admin/legacy-requests", label: "المسار السابق (فريق المنصة)" },
] as const;

export default function AdminNav({ current }: { current: (typeof SECTIONS)[number]["href"] }) {
  return (
    <nav aria-label="أقسام لوحة الإدارة" className="border-b border-charcoal/10 bg-white" data-testid="admin-nav">
      <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-6">
        {SECTIONS.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            aria-current={s.href === current ? "page" : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-3 text-sm ${s.href === current ? "border-gold font-semibold text-charcoal" : "border-transparent text-muted hover:text-charcoal"}`}
          >
            {s.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
