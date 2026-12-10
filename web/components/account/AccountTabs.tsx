import Link from "next/link";
import { Suspense } from "react";
import { and, eq } from "drizzle-orm";
import { Bell, LayoutDashboard, MailPlus, UserRound } from "lucide-react";
import { getCurrentUser, homeFor } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";

type Tab = "home" | "notifications" | "invitations" | "account";

/**
 * شريط تنقل موحّد لصفحات الحساب (طلباتي/لوحتي، الإشعارات، الدعوات، حسابي) — تنقل فقط.
 * وجهة «الرئيسية» بنفس قاعدة AccountNav: العميل العضو في فريق شركة يذهب إلى لوحة الشركة.
 * الصلاحيات تُفحص في كل صفحة كما هي.
 */
export default function AccountTabs({ current }: { current: Tab }) {
  return (
    <Suspense fallback={<div className="h-[49px] border-b border-line bg-white" />}>
      <Tabs current={current} />
    </Suspense>
  );
}

async function Tabs({ current }: { current: Tab }) {
  const user = await getCurrentUser();
  if (!user) return null;
  let home = homeFor(user.role, user.accountType);
  let homeLabel = user.role === "admin" ? "لوحة الإدارة" : user.role === "engineer" ? "مهامي" : home === "/provider" ? "لوحتي" : "طلباتي";
  if (user.role === "client" && home === "/my-requests") {
    const db = await getDb();
    const [member] = await db
      .select({ c: schema.companyMembers.companyId })
      .from(schema.companyMembers)
      .where(and(eq(schema.companyMembers.userId, user.id), eq(schema.companyMembers.active, true)))
      .limit(1);
    if (member) {
      home = "/provider";
      homeLabel = "لوحة الشركة";
    }
  }
  const tabs: { key: Tab; href: string; label: string; icon: typeof Bell }[] = [
    { key: "home", href: home, label: homeLabel, icon: LayoutDashboard },
    { key: "notifications", href: "/notifications", label: "الإشعارات", icon: Bell },
    { key: "invitations", href: "/invitations", label: "الدعوات", icon: MailPlus },
    { key: "account", href: "/account", label: "حسابي", icon: UserRound },
  ];
  return (
    <nav aria-label="أقسام الحساب" className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-6">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            aria-current={t.key === current ? "page" : undefined}
            className={`-mb-px flex min-h-12 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm transition-colors ${
              t.key === current ? "border-gold font-semibold text-charcoal" : "border-transparent text-muted hover:text-charcoal"
            }`}
          >
            <t.icon aria-hidden className="size-4" />
            {t.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
