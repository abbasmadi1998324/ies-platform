"use client";

import { useState, useTransition } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { adminConfirmPhone } from "@/lib/actions/admin-market";

/** توثيق الرقم يدوياً بعد تحقق المدير من الهوية خارج المنصة — السبب إلزامي ويُسجَّل في سجل التدقيق */
export default function PhoneConfirm({ userId, verified, disabled }: { userId: string; verified: boolean; disabled: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (verified) return <span className="inline-flex items-center gap-1 text-xs text-ok"><ShieldCheck aria-hidden className="size-3.5" /> الرقم موثّق</span>;
  return (
    <span className="text-xs">
      <button
        type="button"
        disabled={disabled || pending}
        onClick={() => {
          const note = prompt("توثيق الرقم يدوياً — اكتب كيف تحققت من ملكية الرقم والهوية (مثال: اتصال بالرقم + مطابقة الهوية):");
          if (note === null) return;
          start(async () => {
            setError(null);
            const r = await adminConfirmPhone({ userId, note });
            if (!r.ok) setError(r.error);
          });
        }}
        className="inline-flex items-center gap-1 text-muted underline hover:text-charcoal disabled:opacity-50"
      >
        {pending ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : <ShieldCheck aria-hidden className="size-3.5" />}
        الرقم غير موثّق — توثيق يدوي
      </button>
      {error && <span className="ms-2 text-danger">{error}</span>}
    </span>
  );
}
