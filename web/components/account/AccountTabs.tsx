import { Suspense } from "react";
import { and, eq } from "drizzle-orm";
import SideNav, { SideNavSkeleton } from "@/components/dashboard/SideNav";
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
    <Suspense fallback={<SideNavSkeleton />}>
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
  const tabs: { key: Tab; href: string; label: string; icon: string }[] = [
    { key: "home", href: home, label: homeLabel, icon: "LayoutDashboard" },
    { key: "notifications", href: "/notifications", label: "الإشعارات", icon: "Bell" },
    { key: "invitations", href: "/invitations", label: "الدعوات", icon: "MailPlus" },
    { key: "account", href: "/account", label: "حسابي", icon: "UserRound" },
  ];
  const current_ = tabs.find((t) => t.key === current)?.href ?? "";
  return (
    <SideNav
      label="أقسام الحساب"
      title="حسابي"
      current={current_}
      groups={[{ key: "account", items: tabs.map(({ href, label, icon }) => ({ href, label, icon })) }]}
    />
  );
}
