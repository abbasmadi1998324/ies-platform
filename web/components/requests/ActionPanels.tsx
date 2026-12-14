"use client";

import { useState } from "react";
import { AlertCircle, Check, Loader2, X } from "lucide-react";
import { useAction } from "./useAction";
import { cancelRequest } from "@/lib/actions/wizard";
import { assignEngineer, decideDelivery, decideQuote, qaDecision, releaseDeliverable, requestInfo, sendQuote, startReview } from "@/lib/actions/workflow";
import { btn, inputClass, labelClass } from "@/components/ui/controls";

export function ErrorLine({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="mt-3 flex items-start gap-2 text-sm text-danger">
      <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
      {error}
    </p>
  );
}

const Spin = ({ on }: { on: boolean }) => (on ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null);

/* ───────────── العميل ───────────── */

export function QuoteDecision({ quoteId }: { quoteId: string }) {
  const a = useAction();
  const [note, setNote] = useState("");
  const [rejecting, setRejecting] = useState(false);
  return (
    <div>
      {rejecting && (
        <div className="mb-3">
          <label htmlFor="q-note" className={labelClass}>
            سبب الرفض أو ما تريد تعديله في العرض
          </label>
          <textarea id="q-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass()} />
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        {!rejecting ? (
          <>
            <button className={btn.primary} disabled={a.pending} onClick={() => a.run(() => decideQuote(quoteId, true, ""))}>
              <Spin on={a.pending} />
              <Check aria-hidden className="size-4" /> قبول العرض والبدء
            </button>
            <button className={btn.outline} disabled={a.pending} onClick={() => setRejecting(true)}>
              رفض أو طلب تعديل السعر
            </button>
          </>
        ) : (
          <>
            <button className={btn.danger} disabled={a.pending} onClick={() => a.run(() => decideQuote(quoteId, false, note))}>
              <Spin on={a.pending} /> تأكيد الرفض
            </button>
            <button className={btn.ghost} onClick={() => setRejecting(false)}>
              تراجع
            </button>
          </>
        )}
      </div>
      <ErrorLine error={a.error} />
    </div>
  );
}

export function DeliveryDecision({ requestId }: { requestId: string }) {
  const a = useAction();
  const [feedback, setFeedback] = useState("");
  const [revising, setRevising] = useState(false);
  return (
    <div>
      {revising && (
        <div className="mb-3">
          <label htmlFor="d-feedback" className={labelClass}>
            التعديلات المطلوبة
          </label>
          <textarea id="d-feedback" rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} className={inputClass()} />
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        {!revising ? (
          <>
            <button className={btn.primary} disabled={a.pending} onClick={() => a.run(() => decideDelivery(requestId, true, ""))}>
              <Spin on={a.pending} />
              <Check aria-hidden className="size-4" /> استلام واعتماد المخرجات
            </button>
            <button className={btn.outline} onClick={() => setRevising(true)}>
              طلب تعديل
            </button>
          </>
        ) : (
          <>
            <button className={btn.dark} disabled={a.pending} onClick={() => a.run(() => decideDelivery(requestId, false, feedback))}>
              <Spin on={a.pending} /> إرسال طلب التعديل
            </button>
            <button className={btn.ghost} onClick={() => setRevising(false)}>
              تراجع
            </button>
          </>
        )}
      </div>
      <ErrorLine error={a.error} />
    </div>
  );
}

export function CancelRequest({ requestId, requireReason }: { requestId: string; requireReason: boolean }) {
  const a = useAction();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open)
    return (
      <button className={`${btn.ghost} text-danger hover:text-danger`} onClick={() => setOpen(true)}>
        <X aria-hidden className="size-4" /> إلغاء الطلب
      </button>
    );
  return (
    <div className="border border-danger/30 bg-danger-soft p-4 rounded-lg">
      <label htmlFor="cancel-reason" className={labelClass}>
        سبب الإلغاء {requireReason ? "" : <span className="text-xs font-normal text-muted">(اختياري)</span>}
      </label>
      <textarea id="cancel-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass()} />
      <div className="mt-3 flex gap-3">
        <button className={btn.danger} disabled={a.pending} onClick={() => a.run(() => cancelRequest(requestId, reason))}>
          <Spin on={a.pending} /> تأكيد الإلغاء
        </button>
        <button className={btn.ghost} onClick={() => setOpen(false)}>
          تراجع
        </button>
      </div>
      <ErrorLine error={a.error} />
    </div>
  );
}

/* ───────────── الإدارة ───────────── */

export function RequestInfoForm({ requestId }: { requestId: string }) {
  const a = useAction();
  const [msg, setMsg] = useState("");
  return (
    <div>
      <label htmlFor="info-msg" className={labelClass}>
        ما المطلوب من العميل استكماله؟
      </label>
      <textarea id="info-msg" rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} className={inputClass()} placeholder="مثال: يرجى إرفاق مخططات السقوف بصيغة PDF." />
      <button className={`${btn.outline} mt-3`} disabled={a.pending} onClick={() => a.run(() => requestInfo(requestId, msg), () => setMsg(""))}>
        <Spin on={a.pending} /> طلب استكمال البيانات
      </button>
      <ErrorLine error={a.error} />
    </div>
  );
}

export function QuoteForm({ requestId }: { requestId: string }) {
  const a = useAction();
  const [v, setV] = useState({ amount: "", durationDays: "", validDays: "7", note: "" });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="q-amount" className={labelClass}>
            المبلغ (دينار عراقي)
          </label>
          <input id="q-amount" inputMode="numeric" value={v.amount} onChange={set("amount")} className={inputClass()} placeholder="250000" />
        </div>
        <div>
          <label htmlFor="q-days" className={labelClass}>
            مدة الإنجاز (يوم)
          </label>
          <input id="q-days" inputMode="numeric" value={v.durationDays} onChange={set("durationDays")} className={inputClass()} />
        </div>
        <div>
          <label htmlFor="q-valid" className={labelClass}>
            صلاحية العرض (يوم)
          </label>
          <input id="q-valid" inputMode="numeric" value={v.validDays} onChange={set("validDays")} className={inputClass()} />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="q-note" className={labelClass}>
            نطاق العرض وملاحظات للعميل
          </label>
          <textarea id="q-note" rows={3} value={v.note} onChange={set("note")} className={inputClass()} />
        </div>
      </div>
      <button className={`${btn.primary} mt-4`} disabled={a.pending} onClick={() => a.run(() => sendQuote(requestId, v))}>
        <Spin on={a.pending} /> إرسال عرض السعر للعميل
      </button>
      <ErrorLine error={a.error} />
    </div>
  );
}

export function AssignForm({
  requestId,
  engineers,
  current,
  currentDue,
}: {
  requestId: string;
  engineers: { id: string; fullName: string | null; phone: string | null }[];
  current?: string | null;
  currentDue?: string | null;
}) {
  const a = useAction();
  const [eng, setEng] = useState(current ?? "");
  const [due, setDue] = useState(currentDue ?? "");
  if (!engineers.length) {
    return <p className="text-sm text-muted">لا يوجد مهندسون مفعّلون. عيّن دور «مهندس» لمستخدم من صفحة المستخدمين أولاً.</p>;
  }
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="a-eng" className={labelClass}>
            المهندس المسؤول
          </label>
          <select id="a-eng" value={eng} onChange={(e) => setEng(e.target.value)} className={inputClass()}>
            <option value="">اختر</option>
            {engineers.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName ?? e.phone ?? "—"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="a-due" className={labelClass}>
            موعد التسليم
          </label>
          <input id="a-due" type="date" value={due} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDue(e.target.value)} className={inputClass()} />
        </div>
      </div>
      <button className={`${btn.dark} mt-4`} disabled={a.pending} onClick={() => a.run(() => assignEngineer(requestId, eng, due))}>
        <Spin on={a.pending} /> {current ? "تحديث التعيين" : "تعيين وبدء التنفيذ"}
      </button>
      <ErrorLine error={a.error} />
    </div>
  );
}

export function QaForm({ deliverableId }: { deliverableId: string }) {
  const a = useAction();
  const [note, setNote] = useState("");
  return (
    <div>
      <label htmlFor="qa-note" className={labelClass}>
        ملاحظات الجودة <span className="text-xs font-normal text-muted">(إلزامية عند الإرجاع)</span>
      </label>
      <textarea id="qa-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass()} />
      <div className="mt-3 flex flex-wrap gap-3">
        <button className={btn.primary} disabled={a.pending} onClick={() => a.run(() => qaDecision(deliverableId, true, note))}>
          <Spin on={a.pending} />
          <Check aria-hidden className="size-4" /> اعتماد الجودة
        </button>
        <button className={btn.outline} disabled={a.pending} onClick={() => a.run(() => qaDecision(deliverableId, false, note))}>
          إرجاع للمهندس
        </button>
      </div>
      <ErrorLine error={a.error} />
    </div>
  );
}

export function ReleaseButton({ requestId }: { requestId: string }) {
  const a = useAction();
  return (
    <div>
      <button className={btn.primary} disabled={a.pending} onClick={() => a.run(() => releaseDeliverable(requestId))}>
        <Spin on={a.pending} /> تسليم المخرجات للعميل
      </button>
      <ErrorLine error={a.error} />
    </div>
  );
}

/* ───────────── طلبات التصميم ───────────── */

/** نقل طلب التصميم من «طلب جديد» إلى «قيد المراجعة» */
export function StartReviewButton({ requestId }: { requestId: string }) {
  const a = useAction();
  return (
    <div>
      <p className="mb-4 text-sm leading-7 text-muted">عند البدء تتغير مرحلة الطلب إلى «قيد المراجعة» ويصل إشعار للزبون. بعدها أرسل عرض السعر أو اطلب معلومات إضافية.</p>
      <button className={btn.dark} disabled={a.pending} onClick={() => a.run(() => startReview(requestId))}>
        <Spin on={a.pending} />
        <Check aria-hidden className="size-4" /> بدء مراجعة الطلب
      </button>
      <ErrorLine error={a.error} />
    </div>
  );
}
