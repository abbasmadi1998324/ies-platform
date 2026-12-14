"use client";

import { useState, useTransition } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { adminResetPassword } from "@/lib/actions/admin-market";

/** إعادة تعيين كلمة المرور: تُعرض الكلمة المؤقتة مرة واحدة فقط لتسليمها للمستخدم بعد التحقق من هويته */
export default function PasswordReset({ userId, disabled }: { userId: string; disabled: boolean }) {
  const [pending, start] = useTransition();
  const [temp, setTemp] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="text-xs">
      <button
        type="button"
        disabled={disabled || pending}
        onClick={() => {
          if (!confirm("إصدار كلمة مرور مؤقتة لهذا المستخدم؟ ستُنهى جلساته الحالية. تأكد من هويته قبل تسليمها.")) return;
          start(async () => {
            setError(null);
            const r = await adminResetPassword(userId);
            if (r.ok) setTemp(r.temp);
            else setError(r.error);
          });
        }}
        className="inline-flex items-center gap-1 text-muted underline hover:text-charcoal disabled:opacity-50"
      >
        {pending ? <Loader2 aria-hidden className="size-3.5 animate-spin" /> : <KeyRound aria-hidden className="size-3.5" />}
        كلمة مرور مؤقتة
      </button>
      {temp && (
        <p role="status" className="mt-1 border border-dashed border-ies-gold bg-ies-gold/10 p-2 text-charcoal">
          الكلمة المؤقتة (لن تظهر مجدداً): <strong dir="ltr" className="select-all font-mono">{temp}</strong>
        </p>
      )}
      {error && <p className="mt-1 text-danger">{error}</p>}
    </div>
  );
}
