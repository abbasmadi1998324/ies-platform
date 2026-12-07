import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import AuthCard from "@/components/auth/AuthCard";
import PasswordLoginForm from "@/components/auth/PasswordLoginForm";
import Loading from "@/components/ui/Loading";
import { getCurrentUser, homeFor } from "@/lib/auth/session";

/**
 * الدخول برقم الهاتف وكلمة المرور (سوق الخدمات، كانون الأول 2026).
 * نموذج الدخول السابق (الرقم فقط/OTP) محفوظ في components/auth/LoginForm.tsx وlib/actions/auth.ts ولم يُحذف.
 */
export const metadata: Metadata = { title: "الدخول", robots: { index: false } };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthCard title="الدخول إلى المنصة" subtitle="برقم موبايلك وكلمة المرور.">
      <Suspense fallback={<Loading />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function LoginContent({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : undefined;
  const user = await getCurrentUser();
  if (user?.phone) redirect(next ?? homeFor(user.role, user.accountType));
  return <PasswordLoginForm next={next} />;
}
