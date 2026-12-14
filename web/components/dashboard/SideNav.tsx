"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Bell,
  Calculator,
  ChevronDown,
  History,
  Inbox,
  LayoutDashboard,
  ListChecks,
  MailPlus,
  Scale,
  Settings,
  UserRound,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = { BadgeCheck, Bell, Calculator, History, Inbox, LayoutDashboard, ListChecks, MailPlus, Scale, Settings, UserRound, Users, UsersRound };

export type SideNavItem = { href: string; label: string; icon: keyof typeof ICONS | string; badge?: number };
export type SideNavGroup = { key: string; label?: string; items: SideNavItem[] };

/**
 * الشريط الجانبي الموحّد للوحات التحكم الأربع (العميل، المهندس، الشركة، الإدارة) — تنقل فقط.
 * الصلاحيات تُفحص في كل صفحة كما هي؛ هذا المكوّن لا يمنح ولا يحجب صلاحية.
 * على الشاشات الكبيرة: عمود جانبي مندمج بخلفية الصفحة (بلا صندوق) بمجموعات قابلة للطي، والعنصر الحالي بخلفية زرقاء فاتحة.
 * على الجوال: شريط أفقي قابل للتمرير بتلاشٍ عند الحواف، ويُمرَّر تلقائياً إلى الصفحة الحالية.
 * التخطيط (عمود جانبي بجانب المحتوى) يُطبَّق مركزياً في globals.css عبر [data-dash-nav].
 */
export default function SideNav({ label, title, current, groups, testId }: { label: string; title?: string; current: string; groups: SideNavGroup[]; testId?: string }) {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement>(null);

  // على الجوال: إظهار الصفحة الحالية داخل الشريط الأفقي دون تحريك الصفحة نفسها
  useEffect(() => {
    const box = scrollRef.current;
    const el = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!box || !el || box.scrollWidth <= box.clientWidth) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (r.left < b.left || r.right > b.right) box.scrollLeft += r.left + r.width / 2 - (b.left + b.width / 2);
  }, [current]);

  return (
    <nav
      aria-label={label}
      data-dash-nav
      data-testid={testId}
      className="border-b border-line bg-white lg:border-b-0 lg:border-e lg:bg-transparent lg:pe-5"
    >
      {title && <p className="hidden px-3 pb-3 text-[13px] font-bold text-primary lg:block">{title}</p>}
      <div
        ref={scrollRef}
        className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 [scrollbar-width:none] sm:px-6 max-lg:[mask-image:linear-gradient(to_right,transparent,black_20px,black_calc(100%-20px),transparent)] lg:block lg:space-y-4 lg:overflow-visible lg:p-0 [&::-webkit-scrollbar]:hidden"
      >
        {groups.map((g) => {
          const isClosed = !!closed[g.key] && !g.items.some((i) => i.href === current);
          return (
            <div key={g.key} className="contents lg:block">
              {g.label && (
                <button
                  type="button"
                  aria-expanded={!isClosed}
                  onClick={() => setClosed((c) => ({ ...c, [g.key]: !isClosed }))}
                  className="hidden w-full items-center justify-between rounded-sm px-3 py-1 text-start text-xs font-semibold text-gray transition-colors hover:text-primary lg:flex"
                >
                  {g.label}
                  <ChevronDown aria-hidden className={`size-3.5 transition-transform duration-200 ${isClosed ? "-rotate-90 rtl:rotate-90" : ""}`} />
                </button>
              )}
              <ul className={`contents lg:mt-1 lg:block lg:space-y-0.5 ${isClosed ? "lg:hidden" : ""}`}>
                {g.items.map((n) => {
                  const Icon = ICONS[n.icon] ?? LayoutDashboard;
                  const active = n.href === current;
                  return (
                    <li key={n.href} className="shrink-0">
                      <Link
                        href={n.href}
                        aria-current={active ? "page" : undefined}
                        className={`relative flex min-h-10 items-center gap-3 whitespace-nowrap rounded-sm px-3 text-sm transition-colors lg:min-h-11 lg:before:absolute lg:before:inset-y-2.5 lg:before:-end-[21px] lg:before:w-[2px] lg:before:rounded-full ${
                          active
                            ? "bg-ies-gold100 font-semibold text-ies-ink lg:before:bg-ies-gold"
                            : "font-medium text-ink/80 hover:bg-ies-paper hover:text-ies-ink"
                        }`}
                      >
                        <Icon aria-hidden className={`size-[18px] shrink-0 ${active ? "text-ies-gold700" : "text-gray"}`} strokeWidth={1.75} />
                        <span className="flex-1">{n.label}</span>
                        {!!n.badge && (
                          <span className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-bold leading-5 ${active ? "bg-ies-ink text-white" : "bg-ies-ivory text-ies-ink"}`}>
                            {n.badge > 99 ? "99+" : n.badge}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </nav>
  );
}

/** هيكل مؤقت بنفس مكان الشريط أثناء تحميل بيانات الجلسة */
export function SideNavSkeleton() {
  return (
    <div data-dash-nav aria-hidden className="h-14 border-b border-line bg-white lg:h-64 lg:border-b-0 lg:border-e">
      <span className="sr-only">جارٍ التحميل</span>
    </div>
  );
}
