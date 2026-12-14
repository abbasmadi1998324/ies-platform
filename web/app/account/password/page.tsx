import type { Metadata } from "next";
import { Suspense } from "react";
import AuthCard from "@/components/auth/AuthCard";
import { ChangePasswordForm } from "@/components/auth/PasswordForms";
import Loading from "@/components/ui/Loading";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "كلمة المرور", robots: { index: false } };

export default function PasswordPage({ searchParams }: PageProps<"/account/password">) {
  return (
    <AuthCard title="كلمة المرور">
      <Suspense fallback={<Loading />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/account/password">["searchParams"] }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : undefined;
  const user = await requireUser(undefined, "/account/password");
  const forced = !!user.mustChangePassword;
  return (
    <div className="space-y-5">
      {forced && <p className="border border-warn/30 bg-warn-soft p-3 text-sm leading-7 text-warn rounded-lg">أُعيد تعيين كلمة مرورك من إدارة المنصة. أدخل كلمة المرور المؤقتة ثم اختر كلمة مرور جديدة خاصة بك.</p>}
      {!user.hasPassword && <p className="text-sm leading-7 text-muted">لا توجد كلمة مرور فردية لحسابك بعد. عيّن واحدة الآن.</p>}
      <ChangePasswordForm askCurrent={!!user.hasPassword} currentLabel={forced ? "كلمة المرور المؤقتة" : "كلمة المرور الحالية"} next={next ?? (forced ? "/account" : undefined)} />
    </div>
  );
}
