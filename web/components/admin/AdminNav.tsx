import SideNav, { type SideNavGroup } from "@/components/dashboard/SideNav";

/**
 * تنقل موحّد لأقسام لوحة الإدارة. السوق أولاً، ثم الإعدادات والأدوات، ثم المسار السابق (فريق المنصة) في قسم مستقل.
 * الصلاحية تُفحص في كل صفحة (requireUser(["admin"])) — هذا تنقل فقط.
 */
const GROUPS = [
  {
    key: "market",
    label: "السوق الهندسي",
    items: [
      { href: "/admin", label: "نظرة عامة", icon: "LayoutDashboard" },
      { href: "/admin/market-requests", label: "طلبات السوق", icon: "Inbox" },
      { href: "/admin/providers", label: "مقدمو الخدمة", icon: "UsersRound" },
      { href: "/admin/users", label: "المستخدمون", icon: "Users" },
      { href: "/admin/disputes", label: "النزاعات والشكاوى", icon: "Scale" },
      { href: "/admin/jobs", label: "إعلانات الوظائف", icon: "Inbox" },
    ],
  },
  {
    key: "config",
    label: "الإعدادات والأدوات",
    items: [
      { href: "/admin/settings", label: "الإعدادات", icon: "Settings" },
      { href: "/admin/takeoff-rates", label: "مكتبة حصر الكميات", icon: "Calculator" },
      { href: "/admin/tools-settings", label: "إعدادات الأدوات", icon: "Settings" },
      { href: "/admin/prices", label: "مؤشر الأسعار", icon: "ListChecks" },
      { href: "/admin/cost-rates", label: "أسعار حاسبة الكلفة", icon: "Calculator" },
      { href: "/admin/tools-access", label: "صلاحيات الأدوات", icon: "BadgeCheck" },
    ],
  },
  {
    key: "legacy",
    label: "المسار السابق",
    items: [{ href: "/admin/legacy-requests", label: "المسار السابق (فريق المنصة)", icon: "History" }],
  },
] as const satisfies readonly SideNavGroup[];

type Href = (typeof GROUPS)[number]["items"][number]["href"];

export default function AdminNav({ current }: { current: Href }) {
  return <SideNav label="أقسام لوحة الإدارة" title="لوحة الإدارة" current={current} groups={GROUPS.map((g) => ({ ...g, items: [...g.items] }))} testId="admin-nav" />;
}
