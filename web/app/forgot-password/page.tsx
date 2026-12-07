import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import AuthCard from "@/components/auth/AuthCard";
import { ForgotPasswordForm } from "@/components/auth/PasswordForms";
import Loading from "@/components/ui/Loading";
import { otpProviderName } from "@/lib/auth/otp-provider";

export const metadata: Metadata = { title: "استعادة كلمة المرور", robots: { index: false } };

export default function ForgotPage() {
  return (
    <AuthCard title="استعادة كلمة المرور">
      <Suspense fallback={<Loading />}>
        <Content />
      </Suspense>
    </AuthCard>
  );
}

async function Content() {
  await connection(); // إعدادات المزوّد تُقرأ وقت التشغيل
  return <ForgotPasswordForm otpAvailable={otpProviderName() !== "none"} />;
}
