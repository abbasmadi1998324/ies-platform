import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import LoginForm from "@/components/auth/LoginForm";
import Loading from "@/components/ui/Loading";
import { getCurrentUser, homeFor } from "@/lib/auth/session";
import { otpRequired } from "@/lib/auth/mode";

export const metadata: Metadata = { title: "الدخول | الحلول الهندسية" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <section className="blueprint-grid flex min-h-[75vh] items-center justify-center px-6 py-16">
      <div className="w-full max-w-md">
        <div className="relative border border-charcoal/10 bg-white p-7 shadow-[0_30px_60px_-40px_rgb(34_34_34/0.35)] md:p-9">
          <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-gold" />
          <h1 className="text-2xl font-bold text-charcoal">الدخول إلى المنصة</h1>
          <p className="mt-2 text-sm leading-7 text-muted">برقم موبايلك فقط — بدون تسجيل معقّد أو كلمة مرور.</p>
          <div className="mt-8">
            <Suspense fallback={<Loading />}>
              <LoginContent searchParams={searchParams} />
            </Suspense>
          </div>
        </div>
        <p className="mt-5 flex items-start gap-2 text-xs leading-6 text-muted">
          <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-charcoal" />
          <span>
            بالدخول أنت توافق على{" "}
            <Link href="/terms" className="underline hover:text-charcoal">
              الشروط
            </Link>{" "}
            و
            <Link href="/privacy" className="underline hover:text-charcoal">
              سياسة الخصوصية
            </Link>
            . يُستخدم رقمك للدخول والتواصل بخصوص طلباتك فقط.
          </span>
        </p>
      </div>
    </section>
  );
}

async function LoginContent({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : undefined;
  const user = await getCurrentUser();
  if (user?.phone) redirect(next ?? homeFor(user.role));
  return <LoginForm next={next} otp={otpRequired()} />;
}
