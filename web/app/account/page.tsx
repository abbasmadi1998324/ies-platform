import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Building2, HardHat, KeyRound, LogOut } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import ProfileForm from "@/components/auth/ProfileForm";
import { requireUser } from "@/lib/auth/session";
import { logout } from "@/lib/actions/auth";
import { becomeProvider } from "@/lib/actions/account";
import { formatLocal } from "@/lib/auth/phone";
import { roleLabels } from "@/lib/format";
import { ACCOUNT_TYPES } from "@/lib/auth/accounts";
import { btn, card } from "@/components/ui/controls";

export const metadata: Metadata = { title: "حسابي", robots: { index: false } };

export default function AccountPage() {
  return (
    <>
      <PageHeader title="حسابي" description="بيانات حسابك وكلمة المرور ونوع الحساب." />
      <div className="mx-auto max-w-xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <Account />
        </Suspense>
      </div>
    </>
  );
}

async function Account() {
  const user = await requireUser(undefined, "/account");
  const isProvider = user.accountType === "engineer" || user.accountType === "company";
  return (
    <div className="space-y-6">
      <section className={`${card} p-6`}>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted">رقم الهاتف (للدخول)</dt>
            <dd className="mt-1 font-semibold text-charcoal" dir="ltr">
              {formatLocal(user.phone)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">نوع الحساب</dt>
            <dd className="mt-1 font-semibold text-charcoal">{user.role !== "client" ? roleLabels[user.role] : ACCOUNT_TYPES[user.accountType ?? "customer"]}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs leading-6 text-muted">لتغيير رقم الهاتف تواصل مع إدارة المنصة، فالرقم هو وسيلة الدخول.</p>
      </section>

      <section className={`${card} flex flex-wrap items-center justify-between gap-3 p-6`}>
        <div>
          <p className="font-semibold text-charcoal">رقم الهاتف</p>
          <p className="mt-1 text-xs text-muted">{user.phoneVerified ? "موثّق برمز تحقق." : "غير موثّق — التوثيق شرط لنشر الطلبات وإرسال ملف مقدم الخدمة للمراجعة."}</p>
        </div>
        {!user.phoneVerified && (
          <Link href="/account/verify-phone" className={btn.outline}>
            توثيق الرقم
          </Link>
        )}
      </section>

      <section className={`${card} flex flex-wrap items-center justify-between gap-3 p-6`}>
        <div>
          <p className="font-semibold text-charcoal">كلمة المرور</p>
          <p className="mt-1 text-xs text-muted">{user.hasPassword ? "محمية بكلمة مرور." : "لا توجد كلمة مرور فردية بعد — عيّنها لحماية حسابك."}</p>
        </div>
        <Link href="/account/password" className={btn.outline}>
          <KeyRound aria-hidden className="size-4" /> {user.hasPassword ? "تغيير" : "تعيين"}
        </Link>
      </section>

      <section className={`${card} p-6`}>
        <ProfileForm initial={user} submitLabel="حفظ التغييرات" />
      </section>

      {user.role === "client" && (
        <section id="provider" className={`${card} scroll-mt-24 p-6`}>
          {isProvider ? (
            <>
              <p className="font-semibold text-charcoal">حساب مقدم خدمة</p>
              <Link href="/provider" className={`${btn.dark} mt-4`}>
                لوحة مقدم الخدمة
              </Link>
            </>
          ) : (
            <>
              <p className="font-semibold text-charcoal">تقديم خدماتك عبر المنصة</p>
              <p className="mt-1 text-sm leading-7 text-muted">حوّل حسابك إلى حساب مقدم خدمة. طلباتك السابقة كعميل تبقى كما هي.</p>
              <form action={becomeProvider} className="mt-4 flex flex-wrap gap-3">
                <button name="type" value="engineer" className={btn.outline}>
                  <HardHat aria-hidden className="size-4" /> مهندس مستقل
                </button>
                <button name="type" value="company" className={btn.outline}>
                  <Building2 aria-hidden className="size-4" /> مكتب أو شركة
                </button>
              </form>
            </>
          )}
        </section>
      )}

      <form action={logout}>
        <button className={btn.outline}>
          <LogOut aria-hidden className="size-4 ltr:rotate-180" /> تسجيل الخروج
        </button>
      </form>
    </div>
  );
}
