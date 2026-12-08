import Link from "next/link";
import { and, count, eq, isNull } from "drizzle-orm";
import { Bell, LayoutDashboard, LogIn, UserRound } from "lucide-react";
import { getCurrentUser, homeFor } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";

/** منطقة الحساب في الشريط العلوي — تُعرض خلف Suspense لأنها تقرأ الجلسة */
export default async function AccountNav() {
  const user = await getCurrentUser();

  if (!user || !user.phone) {
    return (
      <Link
        href="/login"
        className="inline-flex items-center gap-2 rounded-sm bg-charcoal px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-gold hover:text-charcoal"
      >
        <LogIn aria-hidden className="size-4" />
        الدخول
      </Link>
    );
  }

  const db = await getDb();
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.notifications)
    .where(and(eq(schema.notifications.userId, user.id), isNull(schema.notifications.readAt)));

  return (
    <div className="flex items-center gap-2">
      <Link
        href="/notifications"
        className="relative flex size-10 items-center justify-center rounded-sm border border-charcoal/15 text-charcoal transition-colors hover:border-charcoal"
        aria-label={n ? `الإشعارات (${n} غير مقروءة)` : "الإشعارات"}
      >
        <Bell aria-hidden className="size-4" />
        {n > 0 && (
          <span className="absolute -end-1.5 -top-1.5 flex min-w-5 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-charcoal">
            {n > 99 ? "99+" : n}
          </span>
        )}
      </Link>
      <Link
        href="/account"
        className="flex size-10 items-center justify-center rounded-sm border border-charcoal/15 text-charcoal transition-colors hover:border-charcoal"
        aria-label="حسابي"
        title="حسابي"
      >
        <UserRound aria-hidden className="size-4" />
      </Link>
      <Link
        href={user.role === "client" && (!user.accountType || user.accountType === "customer") ? "/my-requests" : homeFor(user.role, user.accountType)}
        className="inline-flex items-center gap-2 rounded-sm bg-charcoal px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-gold hover:text-charcoal"
      >
        <LayoutDashboard aria-hidden className="size-4" />
        <span className="max-w-32 truncate">
          {user.role === "admin" ? "لوحة الإدارة" : user.role === "engineer" ? "مهامي" : user.accountType === "engineer" || user.accountType === "company" ? "لوحتي" : "طلباتي"}
        </span>
      </Link>
    </div>
  );
}
