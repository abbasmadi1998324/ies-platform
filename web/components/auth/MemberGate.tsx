import Link from "next/link";
import { Lock, LogIn, UserPlus } from "lucide-react";
import { getMember } from "@/lib/auth/member";

/**
 * يعرض الأداة للعضو المسجّل فقط؛ للزائر صندوق دعوة للتسجيل يعيده إلى الأداة نفسها بعد الدخول.
 * صفحة الأداة نفسها (العنوان والوصف) تبقى مفتوحة لمحركات البحث. يُوضع داخل Suspense لأنه يقرأ الجلسة.
 */
export default async function MemberGate({ next, tool, children }: { next: string; tool: string; children: React.ReactNode }) {
  if (await getMember()) return <>{children}</>;
  const q = `?next=${encodeURIComponent(next)}`;
  return (
    <div className="mx-auto max-w-2xl px-5 py-10 sm:px-6" data-testid="member-gate">
      <div className="ies-card overflow-hidden">
        <div className="h-1.5 bg-beige-light" />
        <div className="p-6 text-center sm:p-9">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-sky text-royal">
            <Lock aria-hidden className="size-6" />
          </span>
          <h2 className="mt-5 font-head text-xl font-bold text-heading sm:text-2xl">سجّل حتى تستخدم {tool}</h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-muted">
            أدوات المنصة مجانية للأعضاء. أنشئ حسابك برقم موبايلك خلال دقيقة، ويوصلك رمز التحقق على الواتساب، وبعدها ترجع لهالأداة مباشرة.
          </p>
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href={`/register${q}`} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-btn bg-primary px-7 text-sm font-semibold text-white transition-colors hover:bg-primary-strong hover:text-white">
              <UserPlus aria-hidden className="size-4" />
              إنشاء حساب مجاني
            </Link>
            <Link href={`/login${q}`} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-btn border border-line bg-white px-7 text-sm font-semibold text-heading transition-colors hover:border-primary/45 hover:bg-sky">
              <LogIn aria-hidden className="size-4" />
              عندي حساب، تسجيل الدخول
            </Link>
          </div>
          <p className="mt-5 text-xs text-muted">ما نشارك رقمك مع أحد، ويُستخدم للدخول بس.</p>
        </div>
      </div>
    </div>
  );
}
