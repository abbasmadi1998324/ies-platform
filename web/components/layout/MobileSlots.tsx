import Link from "next/link";
import { Bell } from "lucide-react";
import MobileTabBar, { TabBarView } from "@/components/layout/MobileTabBar";
import { getMobileMe, type MobileMe } from "@/lib/auth/mobile-me";

/** حالة الزائر: تُعرض حتى تُقرأ الجلسة (Suspense fallback) */
export const GUEST_ME: MobileMe = { loggedIn: false, firstName: null, requestsHref: "/login?next=/my-requests", unread: 0 };

/** البديل المؤقت: نفس الشريط بحالة الزائر، فلا يقفز المحتوى عند ظهور الشريط الحقيقي */
export function TabBarFallback() {
  return <TabBarView me={GUEST_ME} path={null} />;
}

/** شريط الجوال السفلي بحالة الحساب الفعلية */
export async function TabBarSlot() {
  return <MobileTabBar me={await getMobileMe()} />;
}

/** جرس الإشعارات في هيدر الجوال: للمسجّل فقط، بنقطة ذهبية عند وجود غير مقروء */
export async function MobileBell() {
  const me = await getMobileMe();
  if (!me.loggedIn) return null;
  return (
    <Link
      href="/notifications"
      aria-label={me.unread ? `الإشعارات، ${me.unread} غير مقروءة` : "الإشعارات"}
      className="relative flex size-11 items-center justify-center rounded-xl text-current transition hover:bg-black/5 active:scale-95"
    >
      <Bell aria-hidden className="size-[22px]" strokeWidth={1.9} />
      {me.unread > 0 && <span aria-hidden className="absolute end-2.5 top-2.5 size-2.5 rounded-full bg-beige-light ring-2 ring-current/0" />}
    </Link>
  );
}

/** تحية الصفحة الرئيسية على الجوال: «مرحباً عباس» للمسجّل، و«مرحباً بك» للزائر */
export async function Greeting() {
  const me = await getMobileMe();
  return <>{me.firstName ? `مرحباً ${me.firstName}` : "مرحباً بك"}</>;
}
