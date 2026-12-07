"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { adminReviewDocument, adminSetCommission, adminSetProviderStatus } from "@/lib/actions/admin-market";
import { useAction } from "@/components/requests/useAction";
import { ErrorLine } from "@/components/requests/ActionPanels";
import { btn, inputClass, labelClass } from "@/components/ui/controls";

type Status = "incomplete" | "pending_verification" | "verified" | "active" | "suspended" | "rejected" | "banned";

const OPTIONS: { value: Status; label: string; hint: string }[] = [
  { value: "active", label: "تفعيل (بدون توثيق)", hint: "يظهر الملف للعموم. الخدمات التي تتطلب أهلية لا تظهر." },
  { value: "verified", label: "توثيق", hint: "اطّلعت على الوثائق وتطابقت. يظهر مع شارة التوثيق وكل خدماته." },
  { value: "rejected", label: "رفض", hint: "يعود لصاحبه لتعديله وإعادة إرساله. السبب إلزامي." },
  { value: "suspended", label: "إيقاف مؤقت", hint: "يختفي من العموم. السبب إلزامي." },
  { value: "banned", label: "حظر", hint: "منع دائم. السبب إلزامي." },
  { value: "pending_verification", label: "إعادة إلى المراجعة", hint: "" },
];

export function StatusPanel({ ownerType, ownerId, current }: { ownerType: "engineer" | "company"; ownerId: string; current: Status }) {
  const a = useAction();
  const [status, setStatus] = useState<Status>(current === "pending_verification" ? "verified" : current);
  const [note, setNote] = useState("");
  const hint = OPTIONS.find((o) => o.value === status)?.hint;
  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="ps" className={labelClass}>
          القرار
        </label>
        <select id="ps" value={status} onChange={(e) => setStatus(e.target.value as Status)} className={inputClass()}>
          {OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
      </div>
      <div>
        <label htmlFor="pn" className={labelClass}>
          ملاحظة لصاحب الملف
        </label>
        <textarea id="pn" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass()} />
      </div>
      <ErrorLine error={a.error} />
      {a.done && <p className="text-sm text-charcoal">تم الحفظ.</p>}
      <button type="button" disabled={a.pending || status === current} onClick={() => a.run(() => adminSetProviderStatus({ ownerType, ownerId, status, note }))} className={`${btn.dark} w-full`}>
        {a.pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
        حفظ القرار
      </button>
    </div>
  );
}

export function DocActions({ id, status }: { id: string; status: "pending" | "accepted" | "rejected" }) {
  const a = useAction();
  const [note, setNote] = useState("");
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
      {status !== "accepted" && (
        <button type="button" disabled={a.pending} onClick={() => a.run(() => adminReviewDocument({ id, status: "accepted" }))} className="border border-charcoal/20 px-2.5 py-1 hover:border-charcoal">
          قبول
        </button>
      )}
      {status !== "rejected" && (
        <>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="سبب الرفض" aria-label="سبب رفض الوثيقة" className={`${inputClass()} w-48 py-1 text-xs`} />
          <button type="button" disabled={a.pending} onClick={() => a.run(() => adminReviewDocument({ id, status: "rejected", note }))} className="border border-danger/40 px-2.5 py-1 text-danger hover:bg-danger hover:text-white">
            رفض
          </button>
        </>
      )}
      {a.pending && <Loader2 aria-hidden className="size-3.5 animate-spin" />}
      <ErrorLine error={a.error} />
    </div>
  );
}

export function CommissionForm({ percent }: { percent: number }) {
  const a = useAction();
  const [v, setV] = useState(String(percent));
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div>
        <label htmlFor="cm" className={labelClass}>
          نسبة العمولة (%)
        </label>
        <input id="cm" value={v} onChange={(e) => setV(e.target.value)} inputMode="decimal" dir="ltr" className={`${inputClass()} w-32 text-right`} />
      </div>
      <button type="button" disabled={a.pending} onClick={() => a.run(() => adminSetCommission({ percent: Number(v) }))} className={btn.dark}>
        {a.pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
        حفظ
      </button>
      {a.done && <span className="text-sm text-charcoal">تم الحفظ وسُجّل التغيير.</span>}
      <ErrorLine error={a.error} />
    </div>
  );
}
