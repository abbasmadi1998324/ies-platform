import type { Metadata } from "next";
import { Suspense } from "react";
import ProfileForm from "@/components/auth/ProfileForm";
import Loading from "@/components/ui/Loading";
import { homeFor, requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "أكمل بياناتك" };

export default function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  return (
    <section className="blueprint-grid flex min-h-[75vh] items-center justify-center px-6 py-16">
      <div className="relative w-full max-w-md border border-charcoal/10 bg-white p-7 md:p-9">
        <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-gold" />
        <h1 className="text-2xl font-bold text-charcoal">أهلاً بك</h1>
        <p className="mt-2 text-sm leading-7 text-muted">خطوة أخيرة: عرّفنا باسمك ليتمكن فريق المنصة من التواصل معك.</p>
        <div className="mt-8">
          <Suspense fallback={<Loading />}>
            <Content searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </section>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/welcome">["searchParams"] }) {
  const sp = await searchParams;
  const user = await requireUser(undefined, "/welcome");
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : homeFor(user.role, user.accountType);
  return <ProfileForm next={next} initial={user} submitLabel="متابعة" />;
}
