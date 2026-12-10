import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CheckCircle2, Circle, ExternalLink } from "lucide-react";
import ProviderShell from "@/components/provider/ProviderShell";
import SubmitReview from "@/components/provider/SubmitReview";
import Loading from "@/components/ui/Loading";
import CommissionNote from "@/components/market/CommissionNote";
import { loadMyProvider } from "@/lib/market/provider-page";
import { providerPhoneVerified, STATUS_LABELS, type ProviderStatus } from "@/lib/market/provider-account";

export const metadata: Metadata = { title: "لوحة مقدم الخدمة", robots: { index: false } };

export default function ProviderHome() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

const TONE: Record<ProviderStatus, string> = {
  incomplete: "border-charcoal/15 bg-sand text-charcoal",
  pending_verification: "border-info/30 bg-info-soft text-info",
  verified: "border-gold/50 bg-gold/10 text-charcoal",
  active: "border-gold/50 bg-gold/10 text-charcoal",
  suspended: "border-warn/30 bg-warn-soft text-warn",
  rejected: "border-danger/30 bg-danger/5 text-danger",
  banned: "border-danger/30 bg-danger/5 text-danger",
};

const EXPLAIN: Record<ProviderStatus, string> = {
  incomplete: "أكمل الخطوات أدناه ثم أرسل ملفك للمراجعة. ملفك غير ظاهر للعموم بعد.",
  pending_verification: "ملفك قيد المراجعة من إدارة المنصة. يظهر للعموم بعد الموافقة.",
  active: "ملفك ظاهر للعموم. الخدمات التي تتطلب أهلية قانونية تظهر بعد توثيق مؤهلاتك.",
  verified: "ملفك موثّق وظاهر للعموم مع شارة التوثيق.",
  suspended: "ملفك موقوف مؤقتاً وغير ظاهر للعموم. راجع ملاحظة الإدارة.",
  rejected: "لم تتم الموافقة على الملف. عدّل ما ورد في ملاحظة الإدارة ثم أعد الإرسال.",
  banned: "هذا الحساب محظور من تقديم الخدمات.",
};

async function Content() {
  const p = await loadMyProvider("/provider");
  if (p.kind === "new-company") {
    return (
      <ProviderShell title="لوحة مقدم الخدمة" current="/provider">
        <div className="border border-charcoal/10 bg-white p-8">
          <h2 className="text-lg font-bold text-charcoal">أنشئ ملف شركتك</h2>
          <p className="mt-2 text-sm leading-7 text-muted">حسابك من نوع «مكتب أو شركة». ابدأ بإنشاء ملف الشركة، ثم أضف الخدمات ووثائق التسجيل وأعضاء الفريق.</p>
          <Link href="/provider/profile" className="mt-5 inline-flex bg-gold px-5 py-2.5 text-sm font-semibold text-charcoal hover:bg-charcoal hover:text-white">
            إنشاء ملف الشركة
          </Link>
        </div>
      </ProviderShell>
    );
  }
  const done = p.checklist.filter((c) => c.done).length;
  // شرط قائم أصلاً: الإرسال للمراجعة يتطلب رقماً موثّقاً للمرسل، والتفعيل يتطلب رقماً موثّقاً لصاحب الملف (المهندس أو مالك الشركة).
  // يُعرض هنا فقط ليعرف مقدم الخدمة ما ينقصه — لا تغيير في شروط التفعيل.
  const ownerPhone = await providerPhoneVerified(p.kind === "company" ? "company" : "engineer", p.kind === "company" ? p.company.company.id : p.user.id);
  const phoneOk = !!p.user.phoneVerified && ownerPhone;
  const steps = [
    { label: `استكمال الملف (${done}/${p.checklist.length})`, done: done === p.checklist.length },
    { label: p.kind === "company" ? "توثيق رقم الهاتف برمز تحقق (لمرسل الملف ولمالك الشركة)" : "توثيق رقم الهاتف برمز تحقق", done: phoneOk, href: p.user.phoneVerified ? undefined : "/account/verify-phone" },
    { label: "إرسال الملف للمراجعة", done: p.status !== "incomplete" && p.status !== "rejected" },
    { label: "مراجعة إدارة المنصة والتفعيل", done: p.status === "active" || p.status === "verified" },
  ];
  const canSubmit = (p.status === "incomplete" || p.status === "rejected") && done === p.checklist.length && p.ctx.canEdit;
  const isPublic = p.status === "active" || p.status === "verified";
  return (
    <ProviderShell title={p.kind === "company" ? p.company.company.name : p.engineer.profile.displayName} description={p.kind === "company" ? "لوحة الشركة" : "لوحة المهندس"} current="/provider" company={p.kind === "company"}>
      <div className="space-y-6">
        <section className={`border p-5 ${TONE[p.status]}`}>
          <p className="text-xs">حالة الملف</p>
          <p className="mt-1 text-lg font-bold">{STATUS_LABELS[p.status]}</p>
          <p className="mt-2 text-sm leading-7">{EXPLAIN[p.status]}</p>
          {p.statusNote && p.status !== "pending_verification" && <p className="mt-2 border-t border-current/20 pt-2 text-sm leading-7">ملاحظة الإدارة: {p.statusNote}</p>}
          {isPublic && (
            <Link href={p.publicHref} className="mt-3 inline-flex items-center gap-1 text-sm underline">
              عرض صفحتي العامة <ExternalLink aria-hidden className="size-3.5" />
            </Link>
          )}
        </section>

        {!["suspended", "banned"].includes(p.status) && (
          <section className="border border-charcoal/10 bg-white p-6" data-testid="activation-steps">
            <h2 className="font-bold text-charcoal">خطوات تفعيل الحساب</h2>
            <p className="mt-1 text-sm leading-7 text-muted">بعد التفعيل يظهر ملفك للعموم وتصلك الطلبات المطابقة لخدماتك فتقدّم عروضك عليها. قبل التفعيل لا تظهر لك الطلبات.</p>
            <ol className="mt-4 space-y-3">
              {steps.map((st, i) => (
                <li key={st.label} className="flex items-start gap-3 text-sm" data-done={st.done ? "1" : "0"}>
                  {st.done ? <CheckCircle2 aria-label="مكتمل" className="mt-0.5 size-5 shrink-0 text-gold-ink" /> : <Circle aria-label="غير مكتمل" className="mt-0.5 size-5 shrink-0 text-charcoal/30" />}
                  <span className="flex-1 text-charcoal">
                    {i + 1}. {st.label}
                  </span>
                  {!st.done && st.href && (
                    <Link href={st.href} className="shrink-0 text-xs text-muted underline hover:text-charcoal">
                      وثّق الآن
                    </Link>
                  )}
                </li>
              ))}
            </ol>
            {p.status === "pending_verification" && <p className="mt-4 border-t border-charcoal/10 pt-3 text-sm leading-7 text-muted">ملفك الآن لدى إدارة المنصة للمراجعة، وتظهر نتيجتها في هذه الصفحة. لا يلزمك أي إجراء حتى يصدر القرار.</p>}
          </section>
        )}
        <section className="border border-charcoal/10 bg-white p-6">
          <h2 className="font-bold text-charcoal">
            استكمال الملف ({done}/{p.checklist.length})
          </h2>
          <ul className="mt-4 space-y-3">
            {p.checklist.map((c) => (
              <li key={c.key} className="flex items-start gap-3 text-sm">
                {c.done ? <CheckCircle2 aria-label="مكتمل" className="mt-0.5 size-5 shrink-0 text-gold-ink" /> : <Circle aria-label="غير مكتمل" className="mt-0.5 size-5 shrink-0 text-charcoal/30" />}
                <span className="flex-1 text-charcoal">{c.label}</span>
                {!c.done && (
                  <Link href={c.href} className="shrink-0 text-xs text-muted underline hover:text-charcoal">
                    أكمل
                  </Link>
                )}
              </li>
            ))}
          </ul>
          {(p.status === "incomplete" || p.status === "rejected") && (
            <div className="mt-6 border-t border-charcoal/10 pt-5">
              <SubmitReview disabled={!canSubmit} />
              {p.ctx.kind === "company" && !p.ctx.canEdit && <p className="mt-2 text-xs text-muted">الإرسال لمالك الحساب أو مدير الشركة.</p>}
            </div>
          )}
        </section>

        <section className="border border-charcoal/10 bg-white p-6">
          <h2 className="font-bold text-charcoal">الطلبات والعروض</h2>
          <p className="mt-2 text-sm leading-7 text-muted">بعد تفعيل ملفك تصلك الطلبات المنشورة المطابقة لخدماتك (والطلبات الميدانية في محافظتك) فتقدّم عروضك عليها. بعد قبول عرضك يُعتمد الاتفاق وتنفّذ العمل وتسلّمه في مساحة عمل الطلب داخل المنصة. الدفع الإلكتروني عبر المنصة غير مفعّل حالياً.</p>
          <Link href="/provider/requests" className="mt-4 inline-block text-sm font-semibold text-charcoal underline hover:text-gold-ink">
            الطلبات والعروض
          </Link>
        </section>

        <section className="border border-charcoal/10 bg-white p-6 text-sm leading-7 text-muted">
          <h2 className="mb-2 font-bold text-charcoal">العمولة</h2>
          <Suspense fallback="…">
            <CommissionNote />
          </Suspense>
        </section>
      </div>
    </ProviderShell>
  );
}
