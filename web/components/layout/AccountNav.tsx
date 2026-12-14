import Link from "next/link";
import { and, count, eq, gt, isNull, sql } from "drizzle-orm";
import { Bell, LayoutDashboard, LogIn, MailPlus, UserRound } from "lucide-react";
import { getCurrentUser, homeFor } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";

/** منطقة الحساب في الشريط العلوي — تُعرض خلف Suspense لأنها تقرأ الجلسة */
export default async function AccountNav() {
  const user = await getCurrentUser();

  if (!user || !user.phone) {
    return (
      <Link
        href="/login"
        className="inline-flex items-center gap-2 min-h-10 rounded-sm bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-strong"
      >
        <LogIn aria-hidden className="size-4" />
        الدخول
      </Link>
    );
  }

  const db = await getDb();
  const [[{ n }], [{ inv }], [member]] = await Promise.all([
    db
      .select({ n: count() })
      .from(schema.notifications)
      .where(and(eq(schema.notifications.userId, user.id), isNull(schema.notifications.readAt))),
    // دعوات الانضمام إلى فرق الشركات بانتظار رد المستخدم
    db
      .select({ inv: count() })
      .from(schema.companyInvitations)
      .where(and(eq(schema.companyInvitations.inviteeId, user.id), eq(schema.companyInvitations.status, "pending"), gt(schema.companyInvitations.expiresAt, sql`now()`))),
    // عضو في فريق شركة (حسابه «عميل» لكنه يعمل ضمن شركة) — رابط لوحة الشركة بدل طلباته
    db
      .select({ c: schema.companyMembers.companyId })
      .from(schema.companyMembers)
      .where(and(eq(schema.companyMembers.userId, user.id), eq(schema.companyMembers.active, true)))
      .limit(1),
  ]);
  const isProvider = user.accountType === "engineer" || user.accountType === "company" || (user.role === "client" && !!member);
  const home = user.role === "client" ? (isProvider ? "/provider" : "/my-requests") : homeFor(user.role, user.accountType);

  return (
    <div className="flex items-center gap-2">
      <Link
        href="/notifications"
        className="relative flex size-10 items-center justify-center rounded-sm border border-line bg-white text-primary transition-colors hover:border-secondary/45 hover:bg-accent-soft/60"
        aria-label={n ? `الإشعارات (${n} غير مقروءة)` : "الإشعارات"}
      >
        <Bell aria-hidden className="size-4" />
        {n > 0 && (
          <span className="absolute -end-1.5 -top-1.5 flex min-w-5 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-white">
            {n > 99 ? "99+" : n}
          </span>
        )}
      </Link>
      {inv > 0 && (
        <Link
          href="/invitations"
          className="relative flex size-10 items-center justify-center rounded-sm border border-secondary/40 bg-accent-soft text-primary transition-colors hover:border-secondary"
          aria-label={`دعوات الانضمام (${inv})`}
          title="دعوات الانضمام إلى فريق شركة"
          data-testid="nav-invitations"
        >
          <MailPlus aria-hidden className="size-4" />
          <span className="absolute -end-1.5 -top-1.5 flex min-w-5 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-white">{inv > 99 ? "99+" : inv}</span>
        </Link>
      )}
      <Link
        href="/account"
        className="flex size-10 items-center justify-center rounded-sm border border-line bg-white text-primary transition-colors hover:border-secondary/45 hover:bg-accent-soft/60"
        aria-label="حسابي"
        title="حسابي"
      >
        <UserRound aria-hidden className="size-4" />
      </Link>
      <Link
        href={home}
        className="inline-flex items-center gap-2 min-h-10 rounded-sm bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-strong xl:max-2xl:px-3"
      >
        <LayoutDashboard aria-hidden className="size-4" />
        <span className="max-w-32 truncate xl:max-2xl:sr-only">
          {user.role === "admin" ? "لوحة الإدارة" : user.role === "engineer" ? "مهامي" : isProvider ? "لوحتي" : "طلباتي"}
        </span>
      </Link>
    </div>
  );
}
