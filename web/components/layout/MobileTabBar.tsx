"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ClipboardList, House, UserRound, Wrench, type LucideIcon } from "lucide-react";
import type { MobileMe } from "@/lib/auth/mobile-me";

const isActive = (path: string | null, href: string) => !!path && (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

/**
 * شريط التبويب السفلي للجوال (بأسلوب التطبيقات): الرئيسية · الأدوات · الطلبات · الإشعارات · الحساب.
 * كل الروابط حقيقية: «الطلبات» تفتح طلبات العميل أو مقدّم الخدمة حسب الحساب، والزائر يُوجَّه للدخول.
 * العنصر النشط داخل مربع بيجي فاتح بأيقونة ذهبية. ثابت أسفل الشاشة مع حافة الأجهزة (safe-area)، ويُخفى على الشاشات الكبيرة وعند الطباعة.
 */
export default function MobileTabBar({ me }: { me: MobileMe }) {
  return <TabBarView me={me} path={usePathname()} />;
}

/** العرض بلا قراءة المسار — يُستخدم أيضاً كبديل مؤقت ريثما تُقرأ الجلسة */
export function TabBarView({ me, path }: { me: MobileMe; path: string | null }) {
  const reqBase = me.requestsHref.split("?")[0];
  const items: { href: string; label: string; Icon: LucideIcon; active: boolean; badge?: number }[] = [
    { href: "/", label: "الرئيسية", Icon: House, active: isActive(path, "/") },
    {
      href: "/tools",
      label: "الأدوات",
      Icon: Wrench,
      active: ["/tools", "/quantities", "/contracts", "/plan-3d"].some((h) => isActive(path, h)),
    },
    { href: me.requestsHref, label: "الطلبات", Icon: ClipboardList, active: me.loggedIn && ["/my-requests", "/provider/requests", "/admin/market-requests", "/requests", reqBase].some((h) => isActive(path, h)) },
    { href: me.loggedIn ? "/notifications" : "/login?next=/notifications", label: "الإشعارات", Icon: Bell, active: isActive(path, "/notifications"), badge: me.unread },
    { href: me.loggedIn ? "/account" : "/login", label: me.loggedIn ? "الحساب" : "دخول", Icon: UserRound, active: ["/account", "/login", "/register"].some((h) => isActive(path, h)) },
  ];
  return (
    <nav
      aria-label="التنقل السريع"
      data-tabbar
      className="fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
    >
      <div className="mx-auto max-w-lg px-2.5 pb-2">
        <div className="flex h-[66px] items-stretch gap-1 rounded-[22px] border border-line/80 bg-white/95 p-1.5 shadow-[0_-6px_28px_-12px_rgb(11_37_69/0.35)] backdrop-blur-md">
          {items.map(({ href, label, Icon, active, badge }) => (
            <Link
              key={label}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-bold leading-none transition-colors active:scale-[0.97] ${
                active ? "bg-beige-soft text-heading shadow-[inset_0_0_0_1px_rgb(217_195_160/0.7)]" : "text-[#5A6473] hover:text-heading"
              }`}
            >
              <span className="relative">
                <Icon aria-hidden className={`size-[22px] ${active ? "text-gold-ink" : ""}`} strokeWidth={active ? 2.2 : 1.8} />
                {!!badge && badge > 0 && (
                  <span className="absolute -end-2 -top-1.5 flex min-w-[18px] items-center justify-center rounded-full bg-[#C0392B] px-1 text-[10px] font-bold leading-[18px] text-white">
                    {badge > 99 ? "99+" : badge}
                    <span className="sr-only"> غير مقروءة</span>
                  </span>
                )}
              </span>
              {label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
