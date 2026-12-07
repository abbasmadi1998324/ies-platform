import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import Wizard from "@/components/wizard/Wizard";
import PageHeader from "@/components/ui/PageHeader";
import Loading from "@/components/ui/Loading";
import { getService, services } from "@/lib/data/services";
import { isServiceSlug } from "@/lib/services/registry";
import { reviewTypeOf } from "@/lib/services/review-types";
import { designTypeOf } from "@/lib/services/design-types";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { otpRequired } from "@/lib/auth/mode";
import { ActionError, loadRequest } from "@/lib/requests/core";
import { requestFiles } from "@/lib/requests/queries";
import { clientEditable } from "@/lib/requests/status";
import type { UploadedFile } from "@/components/wizard/AttachmentControl";

export function generateStaticParams() {
  return services.map((s) => ({ service: s.slug }));
}

export async function generateMetadata({ params }: PageProps<"/requests/new/[service]">): Promise<Metadata> {
  const { service } = await params;
  const s = getService(service);
  return { title: s ? `طلب ${s.title} | الحلول الهندسية` : "طلب خدمة" };
}

export default function NewRequestPage({ params, searchParams }: PageProps<"/requests/new/[service]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-6 py-16">
          <Loading />
        </div>
      }
    >
      <NewRequest params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function NewRequest({ params, searchParams }: PageProps<"/requests/new/[service]">) {
  const { service } = await params;
  const info = getService(service);
  if (!info || !isServiceSlug(service)) notFound();
  const simple = service === "design-review" || service === "design-request";

  return (
    <>
      <PageHeader
        title={`طلب خدمة: ${info.title}`}
        description={
          simple
            ? service === "design-request"
              ? "اختر نوع التصميم واكتب متطلباتك بكلماتك. فريق المنصة يراجع الطلب ويتواصل معك للاتفاق على الخدمة ثم ينفّذ التصميم."
              : "اختر نوع المراجعة، اكتب بياناتك، وأرفق التصميم. بعد استلام الطلب نتواصل معك لتحديد التفاصيل الفنية والاتفاق على الخدمة."
            : "املأ المراحل التالية. تُحفظ المسودة تلقائياً ويمكنك إكمالها لاحقاً من صفحة طلباتي."
        }
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الخدمات", href: "/services" }, { label: info.title, href: `/services/${service}` }, { label: "طلب جديد" }]}
      />
      <div className="mx-auto max-w-5xl px-6 py-10 md:py-14">
        <Suspense fallback={<Loading />}>
          <WizardLoader service={service} searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function WizardLoader({ service, searchParams }: { service: string; searchParams: PageProps<"/requests/new/[service]">["searchParams"] }) {
  const sp = await searchParams;
  const id = typeof sp.id === "string" ? sp.id : undefined;
  const self = `/requests/new/${service}${id ? `?id=${id}` : ""}`;
  // بدء طلب جديد لا يتطلب الدخول؛ الاسم والرقم يُطلبان في آخر خطوة.
  // متابعة مسودة محفوظة أو تفعيل رمز التحقق يتطلبان الدخول.
  const current = await getCurrentUser();
  if (!current && (id || otpRequired())) await requireUser(undefined, self);
  const user = current;
  if (user && user.role !== "client") {
    return <p className="border border-charcoal/10 bg-sand p-6 text-sm text-muted">إنشاء الطلبات متاح لحسابات العملاء فقط.</p>;
  }
  if (!isServiceSlug(service)) notFound();

  let data: Record<string, unknown> = { governorate: user?.governorate ?? undefined };
  // اختيار نوع مراجعة التصاميم مسبقاً من بطاقات صفحة الخدمة
  if (!id && service === "design-review" && reviewTypeOf(sp.type)) data.review_type = sp.type;
  if (!id && service === "design-request" && designTypeOf(sp.type)) data.design_type = sp.type;
  let step = 0;
  let mode: "draft" | "info_required" = "draft";
  const files: Record<string, UploadedFile[]> = {};

  if (id && user) {
    let req;
    try {
      req = await loadRequest(user, id);
    } catch (e) {
      if (e instanceof ActionError) notFound();
      throw e;
    }
    if (req.clientId !== user.id || req.serviceCode !== service) notFound();
    if (!clientEditable.includes(req.status)) redirect(`/requests/${req.id}`);
    data = req.formData;
    step = req.currentStep;
    mode = req.status === "info_required" ? "info_required" : "draft";
    for (const f of await requestFiles(req.id)) {
      if (f.category !== "input") continue;
      (files[f.slotKey] ??= []).push({ key: f.documentId, documentId: f.documentId, versionId: f.versionId, name: f.name, size: f.size, status: "ready" });
    }
  }

  return (
    <Wizard
      service={service}
      requestId={id}
      initialData={data}
      initialStep={step}
      initialFiles={files}
      mode={mode}
      contact={{ name: user?.fullName ?? null, phone: user?.phone ?? null }}
    />
  );
}
