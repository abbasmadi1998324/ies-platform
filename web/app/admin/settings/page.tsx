import type { Metadata } from "next";
import { Suspense } from "react";
import PageHeader from "@/components/ui/PageHeader";
import AdminNav from "@/components/admin/AdminNav";
import Loading from "@/components/ui/Loading";
import { CommissionForm } from "@/components/admin/ProviderReview";
import { requireUser } from "@/lib/auth/session";
import { getCommissionRateBp, getSetting } from "@/lib/market/settings";
import { ReviewRequiredToggle } from "@/components/market/requests/RequestControls";

export const metadata: Metadata = { title: "إعدادات السوق | لوحة الإدارة", robots: { index: false } };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="إعدادات السوق" crumbs={[{ label: "لوحة الإدارة", href: "/admin" }, { label: "الإعدادات" }]} />
      <AdminNav current="/admin/settings" />
      <div className="mx-auto max-w-3xl px-6 py-10">
        <Suspense fallback={<Loading />}>
          <Content />
        </Suspense>
      </div>
    </>
  );
}

async function Content() {
  await requireUser(["admin"], "/admin/settings");
  const bp = await getCommissionRateBp();
  const review = (await getSetting<boolean>("request_review_required", false)) === true;
  return (
    <div className="space-y-6">
    <section className="border border-charcoal/10 bg-white p-6">
      <h2 className="font-bold text-charcoal">عمولة المنصة</h2>
      <p className="mt-2 text-sm leading-7 text-muted">
        تُعرض النسبة للعملاء ومقدمي الخدمة في صفحات المنصة. عند تفعيل الاتفاقات والدفع تُثبَّت النسبة داخل كل اتفاق لحظة إنشائه، فلا يؤثر تغييرها على الاتفاقات السابقة. كل تغيير يُسجَّل في سجل العمليات.
      </p>
      <div className="mt-5">
        <CommissionForm percent={bp / 100} />
      </div>
    </section>
    <section className="border border-charcoal/10 bg-white p-6">
      <h2 className="font-bold text-charcoal">نشر الطلبات</h2>
      <p className="mt-2 text-sm leading-7 text-muted">عند التفعيل تبقى الطلبات الجديدة «بانتظار المراجعة الأولية» حتى تنشرها الإدارة من صفحة طلبات السوق. عند الإيقاف تُنشر فور إرسالها للمطابقين.</p>
      <div className="mt-4">
        <ReviewRequiredToggle required={review} />
      </div>
    </section>
    </div>
  );
}
