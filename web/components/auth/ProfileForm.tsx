"use client";

import { useActionState } from "react";
import { CheckCircle2, ChevronDown, Loader2 } from "lucide-react";
import { saveProfile, type ProfileState } from "@/lib/actions/auth";
import { governorates } from "@/lib/data/request-fields";
import { btn, inputClass, labelClass } from "@/components/ui/controls";

type Props = {
  next?: string;
  initial: { fullName: string | null; governorate: string | null; email: string | null };
  submitLabel: string;
};

export default function ProfileForm({ next, initial, submitLabel }: Props) {
  const [state, action, pending] = useActionState(saveProfile, {} as ProfileState);
  const e = state.errors ?? {};

  return (
    <form action={action} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next ?? ""} />
      <div>
        <label htmlFor="fullName" className={labelClass}>
          الاسم الكامل
        </label>
        <input
          id="fullName"
          name="fullName"
          autoComplete="name"
          defaultValue={initial.fullName ?? ""}
          className={inputClass(!!e.fullName)}
          aria-invalid={!!e.fullName}
        />
        {e.fullName && <p className="mt-1.5 text-xs text-danger">{e.fullName}</p>}
      </div>
      <div>
        <label htmlFor="governorate" className={labelClass}>
          المحافظة
        </label>
        <div className="relative">
          <select
            id="governorate"
            name="governorate"
            defaultValue={initial.governorate ?? "البصرة"}
            className={`${inputClass(!!e.governorate)} appearance-none pe-10`}
          >
            {governorates.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        </div>
        {e.governorate && <p className="mt-1.5 text-xs text-danger">{e.governorate}</p>}
      </div>
      <div>
        <label htmlFor="email" className={labelClass}>
          البريد الإلكتروني <span className="text-xs font-normal text-muted">(اختياري)</span>
        </label>
        <input
          id="email"
          name="email"
          type="email"
          dir="ltr"
          autoComplete="email"
          defaultValue={initial.email ?? ""}
          className={`${inputClass(!!e.email)} text-right`}
        />
        {e.email && <p className="mt-1.5 text-xs text-danger">{e.email}</p>}
      </div>
      {state.saved && (
        <p role="status" className="flex items-center gap-2 text-sm text-charcoal">
          <CheckCircle2 aria-hidden className="size-4 text-gold-ink" /> تم الحفظ
        </p>
      )}
      <button type="submit" disabled={pending} className={`${btn.dark} w-full py-3`}>
        {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
        {submitLabel}
      </button>
    </form>
  );
}
