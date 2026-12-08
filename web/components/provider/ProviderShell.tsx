import Link from "next/link";
import type { ReactNode } from "react";
import PageHeader from "@/components/ui/PageHeader";

const NAV = [
  { href: "/provider", label: "لوحتي" },
  { href: "/provider/requests", label: "الطلبات والعروض" },
  { href: "/provider/profile", label: "الملف المهني" },
  { href: "/provider/services", label: "الخدمات" },
  { href: "/provider/verification", label: "وثائق التحقق" },
  { href: "/provider/team", label: "فريق الشركة", company: true },
];

/** إطار صفحات مقدم الخدمة */
export default function ProviderShell({ title, description, current, company, children }: { title: string; description?: ReactNode; current: string; company?: boolean; children: ReactNode }) {
  return (
    <>
      <PageHeader crumbs={[{ label: "الرئيسية", href: "/" }, { label: "لوحة مقدم الخدمة", href: "/provider" }, ...(current !== "/provider" ? [{ label: title }] : [])]} title={title} description={description} />
      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 lg:grid-cols-[220px_1fr]">
        <nav aria-label="أقسام لوحة مقدم الخدمة" className="flex gap-1 overflow-x-auto lg:flex-col">
          {NAV.filter((n) => !n.company || company).map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={current === n.href ? "page" : undefined}
              className={`shrink-0 border-s-2 px-4 py-2.5 text-sm ${current === n.href ? "border-gold bg-sand font-semibold text-charcoal" : "border-transparent text-muted hover:text-charcoal"}`}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </>
  );
}
