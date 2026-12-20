import Link from "next/link";
import { and, count, eq, gt, isNull, sql } from "drizzle-orm";
import { Bell, HardHat, LayoutDashboard, LogIn, MailPlus, UserRound } from "lucide-react";
import { getCurrentUser, homeFor } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { btn } from "@/components/ui/controls";

/** منطقة الحساب في الشريط العلوي — تُعرض خلف Suspense لأنها تقرأ الجلسة */
export default async function AccountNav() {
  const user = await getCurrentUser();

  if (!user || !user.phone) {
    return (
      <div className="flex items-center gap-2">
        <Link href="/login" className={`${btn.secondary} whitespace-nowrap px-4`}>
          <LogIn aria-hidden className="size-4" />
          تسجيل الدخول
        </Link>
        <Link href="/register" className={`${btn.primary} whitespace-nowrap px-4`}>
          إنشاء حساب
        </Link>
        {/* دعوة المهندسين: تظهر بين sm وlg فقط؛ على الشاشات الكبيرة شريط القائمة يحمل بند «انضم كمقدّم خدمة» والشريط العلوي فيه الرابط */}
        <Link
          href="/join"
          className="hidden min-h-11 items-center gap-2 whitespace-nowrap rounded-btn border border-[#D9C3A0] bg-beige-soft px-4 text-sm font-semibold text-heading transition-colors hover:bg-beige-light sm:inline-flex lg:hidden"
          data-testid="header-join"
        >
          <HardHat aria-hidden className="size-4 text-gold-ink" />
          انضم كمهندس
        </Link>
      </div>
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
        className="relative flex size-11 items-center justify-center rounded-btn border border-line bg-white text-primary transition-colors hover:border-primary/45 hover:bg-sky"
      >
        {/* الاسم المقروء من المحتوى نفسه فيطابق النص الظاهر (WCAG 2.5.3): «الإشعارات 3 غير مقروءة» */}
        <Bell aria-hidden className="size-4" />
        <span className="sr-only">الإشعارات</span>
        {n > 0 && (
          <span className="absolute -end-1.5 -top-1.5 flex min-w-5 items-center justify-center rounded-full bg-heading px-1 text-xs font-bold text-white">
            {n > 99 ? "99+" : n}
            <span className="sr-only"> غير مقروءة</span>
          </span>
        )}
      </Link>
      {inv > 0 && (
        <Link
          href="/invitations"
          className="relative flex size-11 items-center justify-center rounded-btn border border-primary/40 bg-sky text-primary transition-colors hover:border-secondary"
          title="دعوات الانضمام إلى فريق شركة"
          data-testid="nav-invitations"
        >
          <MailPlus aria-hidden className="size-4" />
          <span className="sr-only">دعوات الانضمام</span>
          <span className="absolute -end-1.5 -top-1.5 flex min-w-5 items-center justify-center rounded-full bg-heading px-1 text-xs font-bold text-white">{inv > 99 ? "99+" : inv}</span>
        </Link>
      )}
      <Link
        href="/account"
        className="flex size-11 items-center justify-center rounded-btn border border-line bg-white text-primary transition-colors hover:border-primary/45 hover:bg-sky"
        aria-label="حسابي"
        title="حسابي"
      >
        <UserRound aria-hidden className="size-4" />
      </Link>
      <Link
        href={home}
        className="inline-flex items-center gap-2 min-h-11 rounded-btn bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-strong "
      >
        <LayoutDashboard aria-hidden className="size-4" />
        <span className="max-w-32 truncate">
          {user.role === "admin" ? "لوحة الإدارة" : user.role === "engineer" ? "مهامي" : isProvider ? "لوحتي" : "طلباتي"}
        </span>
      </Link>
    </div>
  );
}
