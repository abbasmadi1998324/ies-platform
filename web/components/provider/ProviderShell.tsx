import Link from "next/link";
import type { ReactNode } from "react";
import { BadgeCheck, Inbox, LayoutDashboard, ListChecks, UserRound, UsersRound } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";

const NAV = [
  { href: "/provider", label: "لوحتي", icon: LayoutDashboard },
  { href: "/provider/requests", label: "الطلبات والعروض", icon: Inbox },
  { href: "/provider/profile", label: "الملف المهني", icon: UserRound },
  { href: "/provider/services", label: "الخدمات", icon: ListChecks },
  { href: "/provider/verification", label: "وثائق التحقق", icon: BadgeCheck },
  { href: "/provider/team", label: "فريق الشركة", company: true, icon: UsersRound },
];

/** إطار صفحات مقدم الخدمة */
export default function ProviderShell({ title, description, current, company, children }: { title: string; description?: ReactNode; current: string; company?: boolean; children: ReactNode }) {
  return (
    <>
      <PageHeader crumbs={[{ label: "الرئيسية", href: "/" }, { label: "لوحة مقدم الخدمة", href: "/provider" }, ...(current !== "/provider" ? [{ label: title }] : [])]} title={title} description={description} />
      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 lg:grid-cols-[240px_1fr]">
        <nav aria-label="أقسام لوحة مقدم الخدمة" className="-mx-6 flex gap-1 overflow-x-auto border-b border-line px-6 pb-2 lg:mx-0 lg:flex-col lg:self-start lg:border lg:border-line lg:bg-white lg:p-2 lg:sticky lg:top-24">
          <p className="hidden px-3 pb-2 pt-1 text-xs font-medium text-muted lg:block">{company ? "لوحة الشركة" : "لوحة المهندس"}</p>
          {NAV.filter((n) => !n.company || company).map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={current === n.href ? "page" : undefined}
              className={`flex min-h-11 shrink-0 items-center gap-3 rounded-sm border-s-2 px-3 text-sm transition-colors ${current === n.href ? "border-gold bg-gold-soft/70 font-semibold text-charcoal" : "border-transparent text-muted hover:bg-sand hover:text-charcoal"}`}
            >
              <n.icon aria-hidden className={`size-4 ${current === n.href ? "text-gold-ink" : ""}`} />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </>
  );
}
