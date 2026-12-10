"use client";

import { useActionState } from "react";
import { CheckCircle2, Loader2, UserPlus } from "lucide-react";
import { addMember, type FormState } from "@/lib/actions/provider";
import { btn, inputClass, labelClass } from "@/components/ui/controls";
import { ErrorText } from "@/components/auth/FormBits";
import { keepOnSubmit } from "./useKeepForm";

export default function AddMemberForm({ roles }: { roles: { value: string; label: string }[] }) {
  const [state, action, pending] = useActionState(addMember, {} as FormState);
  const e = state.errors ?? {};
  return (
    <form onSubmit={keepOnSubmit(action)} className="grid gap-4 sm:grid-cols-2" noValidate>
      <div>
        <label htmlFor="phone" className={labelClass}>
          رقم موبايل العضو
        </label>
        <input id="phone" name="phone" type="tel" dir="ltr" placeholder="07XXXXXXXXX" className={`${inputClass(!!e.phone)} text-right`} />
        {e.phone ? <p className="mt-1.5 text-xs text-danger">{e.phone}</p> : <p className="mt-1.5 text-xs text-muted">يجب أن يكون للعضو حساب في المنصة.</p>}
      </div>
      <div>
        <label htmlFor="role" className={labelClass}>
          الدور
        </label>
        <select id="role" name="role" className={inputClass(!!e.role)}>
          {roles.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
        {e.role && <p className="mt-1.5 text-xs text-danger">{e.role}</p>}
      </div>
      <div>
        <label htmlFor="publicTitle" className={labelClass}>
          المسمى في الصفحة العامة (اختياري)
        </label>
        <input id="publicTitle" name="publicTitle" className={inputClass()} />
      </div>
      <label className="flex items-end gap-2 pb-3 text-sm text-charcoal">
        <input type="checkbox" name="isPublic" className="accent-gold" />
        يظهر ضمن فريق العمل في الصفحة العامة
      </label>
      {e.form && (
        <div className="sm:col-span-2">
          <ErrorText>{e.form}</ErrorText>
        </div>
      )}
      {state.saved && (
        <p role="status" className="flex items-center gap-2 text-sm text-charcoal sm:col-span-2">
          <CheckCircle2 aria-hidden className="size-4 text-gold-ink" /> أُرسلت الدعوة — يُضاف العضو بعد قبوله
        </p>
      )}
      <div className="sm:col-span-2">
        <button type="submit" disabled={pending} className={btn.dark}>
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <UserPlus aria-hidden className="size-4" />}
          إرسال دعوة
        </button>
      </div>
    </form>
  );
}
