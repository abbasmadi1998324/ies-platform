import type { ReactNode } from "react";
import PageHeader from "@/components/ui/PageHeader";
import SideNav from "@/components/dashboard/SideNav";

const NAV = [
  { href: "/provider", label: "لوحتي", icon: "LayoutDashboard" },
  { href: "/provider/requests", label: "الطلبات والعروض", icon: "Inbox" },
  { href: "/provider/profile", label: "الملف المهني", icon: "UserRound" },
  { href: "/provider/services", label: "الخدمات", icon: "ListChecks" },
  { href: "/provider/verification", label: "وثائق التحقق", icon: "BadgeCheck" },
  { href: "/provider/team", label: "فريق الشركة", company: true, icon: "UsersRound" },
];

/**
 * إطار صفحات مقدم الخدمة (المهندس والشركة): ترويسة، ثم الشريط الجانبي الموحّد، ثم المحتوى.
 * رابط «فريق الشركة» يظهر للشركة فقط كما كان؛ الصلاحيات تُفحص في كل صفحة.
 */
export default function ProviderShell({ title, description, current, company, children }: { title: string; description?: ReactNode; current: string; company?: boolean; children: ReactNode }) {
  return (
    <>
      <PageHeader crumbs={[{ label: "الرئيسية", href: "/" }, { label: "لوحة مقدم الخدمة", href: "/provider" }, ...(current !== "/provider" ? [{ label: title }] : [])]} title={title} description={description} />
      <SideNav
        label="أقسام لوحة مقدم الخدمة"
        title={company ? "لوحة الشركة" : "لوحة المهندس"}
        current={current}
        groups={[{ key: "provider", items: NAV.filter((n) => !n.company || company).map(({ href, label, icon }) => ({ href, label, icon })) }]}
      />
      <div className="mx-auto w-full max-w-7xl min-w-0 px-5 py-10 sm:px-6">{children}</div>
    </>
  );
}
