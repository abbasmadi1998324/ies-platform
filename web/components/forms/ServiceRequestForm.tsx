"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Info, Loader2 } from "lucide-react";
import FormFieldInput from "./FormFieldInput";
import { submitServiceRequest } from "@/lib/actions/service-request";
import { contactFields, serviceFormFields } from "@/lib/data/request-fields";
import type { ServiceSlug } from "@/lib/data/services";
import type { RequestState } from "@/lib/forms/types";

const initialState: RequestState = { status: "idle" };

/** الغلاف يسمح بإعادة تهيئة النموذج بالكامل بعد الإرسال الناجح */
export default function ServiceRequestForm({ slug }: { slug: ServiceSlug }) {
  const [formKey, setFormKey] = useState(0);
  return <RequestForm key={formKey} slug={slug} onReset={() => setFormKey((k) => k + 1)} />;
}

function RequestForm({ slug, onReset }: { slug: ServiceSlug; onReset: () => void }) {
  const action = submitServiceRequest.bind(null, slug);
  const [state, formAction, pending] = useActionState(action, initialState);
  const summaryRef = useRef<HTMLDivElement>(null);
  const successRef = useRef<HTMLDivElement>(null);

  // نقل التركيز إلى ملخص الأخطاء أو رسالة النجاح لقارئات الشاشة
  useEffect(() => {
    if (state.status === "error") summaryRef.current?.focus();
    if (state.status === "success") successRef.current?.focus();
  }, [state]);

  if (state.status === "success") {
    return (
      <div ref={successRef} tabIndex={-1} className="py-6 text-center focus:outline-none" role="status">
        <CheckCircle2 aria-hidden className="mx-auto size-12 text-gold" strokeWidth={1.5} />
        <h3 className="mt-5 text-xl font-bold text-charcoal">تم التحقق من بيانات طلبك</h3>
        <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-muted">
          طلب خدمة «{state.serviceTitle}» مكتمل وصحيح.
        </p>
        <PreviewNotice className="mx-auto mt-6 max-w-md text-start" />
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onReset}
            className="rounded-sm border border-charcoal px-6 py-3 text-sm font-semibold text-charcoal transition-colors hover:bg-charcoal hover:text-white"
          >
            إرسال طلب آخر
          </button>
          <Link
            href="/services"
            className="rounded-sm px-6 py-3 text-sm font-semibold text-muted transition-colors hover:text-charcoal"
          >
            تصفح الخدمات
          </Link>
        </div>
      </div>
    );
  }

  const errors = state.status === "error" ? state.errors : {};

  return (
    <form
      action={formAction}
      noValidate
      onSubmit={(event) => {
        // نمنع إعادة تعيين الحقول تلقائياً حتى يحتفظ المستخدم بما كتبه عند وجود أخطاء
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => formAction(formData));
      }}
      className="space-y-10"
    >
      <PreviewNotice />

      {state.status === "error" && (
        <div
          ref={summaryRef}
          tabIndex={-1}
          role="alert"
          className="flex items-start gap-3 border-s-2 border-danger bg-danger/5 p-4 text-sm text-danger focus:outline-none"
        >
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>{state.message}</span>
        </div>
      )}

      <FieldGroup title="تفاصيل المشروع">
        {serviceFormFields[slug].map((field) => (
          <FormFieldInput key={field.name} field={field} error={errors[field.name]} />
        ))}
      </FieldGroup>

      <FieldGroup title="بيانات التواصل">
        {contactFields.map((field) => (
          <FormFieldInput key={field.name} field={field} error={errors[field.name]} />
        ))}
      </FieldGroup>

      <div className="flex flex-col gap-4 border-t border-charcoal/10 pt-8 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-6 text-muted">
          بإرسال الطلب، توافق على تواصل فريق المنصة معك بخصوص طلبك.
        </p>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-sm bg-gold px-8 py-3.5 text-sm font-semibold text-charcoal transition-colors hover:bg-charcoal hover:text-white disabled:cursor-wait disabled:opacity-70"
        >
          {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {pending ? "جارٍ الإرسال…" : "إرسال الطلب"}
        </button>
      </div>
    </form>
  );
}

function FieldGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="flex items-center gap-3 text-base font-bold text-charcoal">
        <span aria-hidden className="h-4 w-0.5 bg-gold" />
        {title}
      </h3>
      <div className="mt-6 grid gap-x-5 gap-y-6 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function PreviewNotice({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-start gap-3 border border-beige/50 bg-sand p-4 text-xs leading-6 text-muted ${className}`}>
      <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-charcoal" />
      <p>
        <strong className="font-semibold text-charcoal">نسخة تجريبية:</strong> يتم حالياً التحقق من بيانات
        الطلب فقط دون حفظها. سيُفعَّل الإرسال الفعلي ورفع المخططات بعد ربط المنصة بقاعدة البيانات.
      </p>
    </div>
  );
}
