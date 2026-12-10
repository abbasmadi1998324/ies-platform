import Link from "next/link";
import { Calculator, History, Inbox, LayoutDashboard, Scale, Settings, Users, UsersRound } from "lucide-react";

/**
 * تنقل موحّد لأقسام لوحة الإدارة. السوق أولاً، ثم الأدوات، ثم المسار السابق (فريق المنصة) في قسم مستقل.
 * الصلاحية تُفحص في كل صفحة (requireUser(["admin"])) — هذا تنقل فقط.
 */
const SECTIONS = [
  { href: "/admin", label: "نظرة عامة", icon: LayoutDashboard },
  { href: "/admin/market-requests", label: "طلبات السوق", icon: Inbox },
  { href: "/admin/providers", label: "مقدمو الخدمة", icon: UsersRound },
  { href: "/admin/users", label: "المستخدمون", icon: Users },
  { href: "/admin/disputes", label: "النزاعات والشكاوى", icon: Scale },
  { href: "/admin/settings", label: "الإعدادات", icon: Settings },
  { href: "/admin/takeoff-rates", label: "مكتبة حصر الكميات", icon: Calculator },
  { href: "/admin/legacy-requests", label: "المسار السابق (فريق المنصة)", icon: History },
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
            className={`-mb-px flex min-h-12 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm transition-colors ${s.href === current ? "border-gold font-semibold text-charcoal" : "border-transparent text-muted hover:text-charcoal"}`}
          >
            <s.icon aria-hidden className={`size-4 ${s.href === current ? "text-gold-ink" : ""}`} />
            {s.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
