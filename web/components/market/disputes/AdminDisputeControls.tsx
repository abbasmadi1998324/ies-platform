"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { adminDisputeStatement, grantDisputeAccess, resolveDispute } from "@/lib/actions/disputes-admin";
import { btn, inputClass, labelClass } from "@/components/ui/controls";
import { ErrorText } from "@/components/auth/FormBits";

type Result = { ok: true } | { ok: false; error: string };

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const exec = (fn: () => Promise<Result>, after?: () => void) =>
    start(async () => {
      setError(null);
      try {
        const r = await fn();
        if (!r.ok) setError(r.error);
        else {
          after?.();
          router.refresh();
        }
      } catch {
        setError("تعذّر الاتصال بالخادم. حاول مجدداً.");
      }
    });
  return { pending, error, exec };
}

const Spin = ({ on }: { on: boolean }) => (on ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null);

/** تسجيل سبب الاطلاع الاستثنائي قبل عرض أي دليل */
export function GrantAccess({ disputeId }: { disputeId: string }) {
  const [reason, setReason] = useState("");
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-3 border border-ies-gold/40 bg-ies-gold/5 p-5 rounded-lg" data-testid="grant-form">
      <p className="text-sm leading-7 text-charcoal">
        محتوى مساحة العمل خاص بطرفي الطلب. للاطلاع على الأدلة سجّل سبب الاطلاع؛ يُحفظ مع هويتك ووقت الاطلاع وعنوانك، ويظهر للطرفين. الاطلاع صالح لساعتين، ولا يتيح تعديل أي دليل أو حذفه.
      </p>
      <label htmlFor="grant-reason" className={labelClass}>
        سبب الاطلاع
      </label>
      <textarea id="grant-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass()} />
      <button type="button" disabled={pending} onClick={() => exec(() => grantDisputeAccess({ disputeId, reason }))} className={btn.dark}>
        <Spin on={pending} /> تسجيل السبب وعرض الأدلة
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function AdminStatement({ disputeId }: { disputeId: string }) {
  const [body, setBody] = useState("");
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-2">
      <label htmlFor="admin-statement" className={labelClass}>
        إفادة الإدارة للطرفين (طلب توضيح أو مستند، أو إشعار بالمراجعة)
      </label>
      <textarea id="admin-statement" rows={3} value={body} onChange={(e) => setBody(e.target.value)} className={inputClass()} />
      <button type="button" disabled={pending} onClick={() => exec(() => adminDisputeStatement({ disputeId, body }), () => setBody(""))} className={btn.outline}>
        <Spin on={pending} /> إرسال الإفادة
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function ResolveDispute({ disputeId, options }: { disputeId: string; options: { value: string; label: string }[] }) {
  const [resolution, setResolution] = useState("");
  const [note, setNote] = useState("");
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-3 border border-line p-4 rounded-lg" data-testid="resolve-form">
      <fieldset className="space-y-2 text-sm">
        <legend className={labelClass}>القرار</legend>
        {options.map((o) => (
          <label key={o.value} className="flex items-center gap-2">
            <input type="radio" name="resolution" value={o.value} checked={resolution === o.value} onChange={() => setResolution(o.value)} className="accent-gold" /> {o.label}
          </label>
        ))}
      </fieldset>
      <label htmlFor="resolve-note" className={labelClass}>
        مسوّغات القرار (تظهر للطرفين)
      </label>
      <textarea id="resolve-note" rows={4} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass()} />
      <button type="button" disabled={pending || !resolution} onClick={() => exec(() => resolveDispute({ disputeId, resolution, note }))} className={btn.dark}>
        <Spin on={pending} /> إصدار القرار
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}
