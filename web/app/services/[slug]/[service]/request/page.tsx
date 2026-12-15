import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AlertTriangle, Info } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import RequestForm from "@/components/market/requests/RequestForm";
import { getService } from "@/lib/market/catalog";
import { getRequestForm, getRequestRow } from "@/lib/market/requests";
import { getCurrentUser } from "@/lib/auth/session";
import { governorates } from "@/lib/data/request-fields";
import { one } from "@/lib/market/params";

export const metadata: Metadata = { title: "طلب خدمة", robots: { index: false } };

/** معالج الطلب: يبدأ دون تسجيل (حساب ضيف عند الحفظ) والحساب يُطلب عند الإرسال */
export default function NewRequestPage({ params, searchParams }: PageProps<"/services/[slug]/[service]/request">) {
  return (
    <Suspense fallback={<Loading />}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: { params: Promise<{ slug: string; service: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug, service } = await params;
  const sp = await searchParams;
  const edit = one(sp, "edit");
  const row = await getService(service);
  if (!row || row.category.slug !== slug) notFound();
  const { service: s, category: c } = row;
  const [form, user] = await Promise.all([getRequestForm(s.formKey), getCurrentUser()]);

  // قيم أولية من صندوق «ابدأ طلبك» (عبر /requests/start): المحافظة والمساحة — تُستعمل فقط إن كانت صالحة
  // وكان في نموذج الخدمة حقل مساحة. العميل يراها ويعدّلها، والتحقق عند الإرسال كما هو.
  const preGov = one(sp, "governorate");
  const preArea = Number(one(sp, "area"));
  const areaField = form.fields.find((f) => f.name === "area");
  const preAnswers: Record<string, string> = {};
  if (areaField && Number.isFinite(preArea) && preArea >= 1 && preArea <= 1_000_000) {
    preAnswers.area = areaField.type === "number" ? String(Math.round(preArea)) : `${Math.round(preArea)} م²`;
  }
  let initial: Parameters<typeof RequestForm>[0]["initial"] = {
    deliveryMode: s.deliveryModes[0],
    governorate: preGov && governorates.some((g) => g.value === preGov) ? preGov : (user?.governorate ?? ""),
    ...(Object.keys(preAnswers).length ? { answers: preAnswers } : {}),
  };
  let requestId: string | undefined;
  if (edit) {
    const r = await getRequestRow(edit);
    if (!r || !user || r.request.clientId !== user.id || r.request.serviceId !== s.id) notFound();
    if (r.request.status !== "draft") {
      return (
        <div className="mx-auto max-w-3xl px-6 py-16">
          <p className="border border-info/25 bg-info-soft p-4 text-sm text-info rounded-lg">لا يمكن تعديل الطلب بعد إرساله. <Link href={`/my-requests/${edit}`} className="font-semibold underline">العودة إلى الطلب</Link></p>
        </div>
      );
    }
    requestId = edit;
    const q = r.request;
    initial = { title: q.title, description: q.description, deliveryMode: q.deliveryMode, governorate: q.governorate, city: q.city, budgetMin: q.budgetMin, budgetMax: q.budgetMax, desiredDate: q.desiredDate, answers: q.answers };
  }

  return (
    <>
      <PageHeader
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: c.name, href: `/services/${c.slug}` }, { label: s.name, href: `/services/${c.slug}/${s.slug}` }, { label: requestId ? "تعديل المسودة" : "طلب الخدمة" }]}
        title={form.title === "طلب خدمة هندسية" ? `طلب: ${s.name}` : `${form.title} — ${s.name}`}
        description={form.intro || "صف طلبك؛ يصل إلى المهندسين والشركات المطابقين فيقدمون عروضهم وتختار منها."}
      />
      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 lg:grid-cols-[1fr_300px]">
        <div>
          {user?.role === "admin" ? (
            <p className="border border-warn/30 bg-warn-soft p-4 text-sm text-warn rounded-lg">حساب الإدارة لا يقدّم طلبات خدمة.</p>
          ) : (
            <RequestForm serviceId={s.id} requestId={requestId} deliveryModes={s.deliveryModes} fields={form.fields} governorates={governorates} initial={initial} />
          )}
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="ies-card p-5 text-sm leading-7">
            <p className="font-bold text-charcoal">{s.name}</p>
            <p className="mt-1 text-muted">{c.name}</p>
            {s.requiresVerification && <p className="mt-3 text-charcoal">يصل هذا الطلب إلى مقدمي خدمة تحققت المنصة من مؤهلاتهم فقط.</p>}
          </div>
          {s.notice && (
            <p className="flex gap-2 border border-warn/30 bg-warn-soft p-4 text-sm leading-7 text-warn rounded-lg">
              <AlertTriangle aria-hidden className="mt-1 size-4 shrink-0" /> {s.notice}
            </p>
          )}
          <p className="flex gap-2 border border-info/25 bg-info-soft p-4 text-sm leading-7 text-info rounded-lg">
            <Info aria-hidden className="mt-1 size-4 shrink-0" />
            لا تكتب رقم هاتفك أو بياناتك الشخصية في وصف الطلب؛ التواصل يتم داخل المنصة.
          </p>
          {form.filesHint && <p className="text-xs leading-6 text-muted">الملفات: {form.filesHint}</p>}
        </aside>
      </div>
    </>
  );
}
