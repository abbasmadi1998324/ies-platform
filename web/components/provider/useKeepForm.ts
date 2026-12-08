"use client";

import { startTransition, type FormEvent } from "react";

/**
 * React 19 يعيد ضبط حقول النموذج تلقائياً بعد إجراء <form action>، فيضيع ما كتبه المستخدم عند ظهور خطأ.
 * هذا المعالج يرسل النموذج يدوياً فتبقى القيم كما أدخلها.
 */
export function keepOnSubmit(dispatch: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // يشمل الزر الذي أرسل النموذج (name/value) مثل «إعادة إرسال الرمز»
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, submitter && "form" in submitter ? submitter : null);
    startTransition(() => dispatch(fd));
  };
}
