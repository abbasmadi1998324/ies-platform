import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { otpAvailable } from "@/lib/auth/otp-provider";
import AuthCard from "@/components/auth/AuthCard";
import RegisterForm from "@/components/auth/RegisterForm";
import Loading from "@/components/ui/Loading";
import { getCurrentUser, homeFor } from "@/lib/auth/session";

export const metadata: Metadata = { title: "إنشاء حساب", description: "أنشئ حساباً كعميل أو مهندس أو شركة هندسية.", alternates: { canonical: "/register" } };

export default function RegisterPage({ searchParams }: PageProps<"/register">) {
  return (
    <AuthCard wide title="إنشاء حساب" subtitle="حساب واحد برقم موبايلك. يمكنك تصفح الخدمات دون حساب؛ الحساب لازم لإرسال الطلبات أو لتقديم خدماتك.">
      <Suspense fallback={<Loading />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/register">["searchParams"] }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : undefined;
  const type = typeof sp.type === "string" ? sp.type : undefined;
  const user = await getCurrentUser();
  if (user?.phone) redirect(next ?? homeFor(user.role, user.accountType));
  return <RegisterForm next={next} initialType={type} otpReady={otpAvailable()} />;
}
