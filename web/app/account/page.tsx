import type { Metadata } from "next";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import ProfileForm from "@/components/auth/ProfileForm";
import { requireUser } from "@/lib/auth/session";
import { logout } from "@/lib/actions/auth";
import { formatLocal } from "@/lib/auth/phone";
import { roleLabels } from "@/lib/format";
import { btn, card } from "@/components/ui/controls";

export const metadata: Metadata = { title: "حسابي | الحلول الهندسية", robots: { index: false } };

export default function AccountPage() {
  return (
    <>
      <PageHeader title="حسابي" description="بياناتك التي يراها فريق المنصة عند التواصل معك." />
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
            <dd className="mt-1 font-semibold text-charcoal">{roleLabels[user.role]}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs leading-6 text-muted">لتغيير رقم الهاتف راسل الفريق من أحد طلباتك، فالرقم هو وسيلة الدخول والتحقق.</p>
      </section>
      <section className={`${card} p-6`}>
        <ProfileForm initial={user} submitLabel="حفظ التغييرات" />
      </section>
      <form action={logout}>
        <button className={btn.outline}>
          <LogOut aria-hidden className="size-4 ltr:rotate-180" /> تسجيل الخروج
        </button>
      </form>
    </div>
  );
}
