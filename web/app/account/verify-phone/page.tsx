import type { Metadata } from "next";
import { Suspense } from "react";
import AuthCard from "@/components/auth/AuthCard";
import { VerifyPhoneForm } from "@/components/auth/PasswordForms";
import Loading from "@/components/ui/Loading";
import { requireUser } from "@/lib/auth/session";
import { otpAvailable } from "@/lib/auth/otp-provider";

export const metadata: Metadata = { title: "توثيق رقم الهاتف", robots: { index: false } };

export default function VerifyPhonePage({ searchParams }: PageProps<"/account/verify-phone">) {
  return (
    <AuthCard title="توثيق رقم الهاتف">
      <Suspense fallback={<Loading />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/account/verify-phone">["searchParams"] }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : undefined;
  const user = await requireUser(undefined, "/account/verify-phone");
  if (user.phoneVerified) return <p role="status" className="border border-ok/30 bg-ok-soft p-4 text-sm text-ok rounded-lg">رقم هاتفك موثّق.</p>;
  return <VerifyPhoneForm phone={user.phone} next={next} otpReady={otpAvailable()} />;
}
