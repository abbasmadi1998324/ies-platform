"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Send, Upload } from "lucide-react";
import { archiveRequestFile, cancelRequest, decideProposal, sendProposalMessage, setReceiving, submitRequest, withdrawProposal, adminReviewRequest, adminSetRequestReview, type RequestFormState } from "@/lib/actions/market-requests";
import { btn, inputClass, labelClass } from "@/components/ui/controls";
import { ErrorText } from "@/components/auth/FormBits";
import { finishMarketFileUpload, startMarketFileUpload } from "@/lib/actions/uploads";
import { directUpload } from "@/components/uploads/directUpload";
import { keepOnSubmit } from "@/components/provider/useKeepForm";

type Result = { ok: true } | { ok: false; error: string };

function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const exec = (fn: () => Promise<Result>, after?: (r: Result) => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) setError(r.error);
      after?.(r);
    });
  return { pending, error, exec };
}

/** رفع ملفات الطلب */
export function RequestFileUploader({ requestId, accept, hint }: { requestId: string; accept: string; hint: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        // رفع مباشر إلى التخزين برابط موقّع، ثم فحص الملف على الخادم قبل تسجيله
        try {
          await directUpload(file, () => startMarketFileUpload({ requestId, name: file.name, size: file.size }), finishMarketFileUpload);
        } catch (e) {
          setError(`${file.name}: ${e instanceof Error ? e.message : "تعذر رفع الملف."}`);
          break;
        }
      }
    } catch {
      setError("تعذر الاتصال بالخادم.");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
      router.refresh();
    }
  }

  return (
    <div className="space-y-2">
      <label className={`${btn.outline} cursor-pointer`}>
        {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Upload aria-hidden className="size-4" />}
        {busy ? "جارٍ الرفع…" : "إرفاق ملفات"}
        <input ref={ref} type="file" multiple accept={accept} className="sr-only" disabled={busy} onChange={(e) => upload(e.currentTarget.files)} data-testid="request-file" />
      </label>
      <p className="text-xs text-muted">{hint}</p>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function ArchiveFileButton({ fileId }: { fileId: string }) {
  const { pending, error, exec } = useAction();
  return (
    <>
      <button type="button" disabled={pending} onClick={() => exec(() => archiveRequestFile(fileId))} className="text-xs text-muted underline hover:text-danger">
        إزالة
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </>
  );
}

/** إرسال المسودة. الضيف يُوجَّه لإنشاء حساب ثم يعود للطلب نفسه */
export function SubmitRequestButton({ requestId, isGuest }: { requestId: string; isGuest: boolean }) {
  const router = useRouter();
  const { pending, error, exec } = useAction();
  const next = `/my-requests/${requestId}`;
  if (isGuest) {
    return (
      <div className="space-y-3">
        <p className="text-sm leading-7 text-muted">لإرسال الطلب أنشئ حساباً (رقم الهاتف وكلمة مرور) أو سجّل الدخول. تبقى المسودة والملفات كما هي.</p>
        <div className="flex flex-wrap gap-3">
          <a href={`/register?next=${encodeURIComponent(next)}`} className={btn.primary}>
            إنشاء حساب وإرسال الطلب
          </a>
          <a href={`/login?next=${encodeURIComponent(next)}`} className={btn.outline}>
            لدي حساب
          </a>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={pending}
        className={`${btn.primary} px-8 py-3`}
        onClick={() =>
          exec(
            () => submitRequest(requestId),
            (r) => {
              if (r.ok && (r as { needAccount?: boolean }).needAccount) router.push(`/register?next=${encodeURIComponent(next)}`);
            },
          )
        }
      >
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Send aria-hidden className="size-4" />}
        إرسال الطلب
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function CancelRequest({ requestId, draft }: { requestId: string; draft: boolean }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { pending, error, exec } = useAction();
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className={btn.ghost}>
        {draft ? "إلغاء المسودة" : "إلغاء الطلب"}
      </button>
    );
  return (
    <div className="space-y-3 border border-danger/25 bg-danger-soft p-4 rounded-lg">
      <label htmlFor="cancel-reason" className={labelClass}>
        سبب الإلغاء {draft ? "(اختياري)" : ""}
      </label>
      <textarea id="cancel-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass()} />
      <div className="flex gap-2">
        <button type="button" disabled={pending} onClick={() => exec(() => cancelRequest({ requestId, reason }))} className={btn.danger}>
          {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
          تأكيد الإلغاء
        </button>
        <button type="button" onClick={() => setOpen(false)} className={btn.ghost}>
          تراجع
        </button>
      </div>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function ReceivingToggle({ requestId, open }: { requestId: string; open: boolean }) {
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-2">
      <button type="button" disabled={pending} onClick={() => exec(() => setReceiving({ requestId, open }))} className={btn.outline}>
        {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
        {open ? "إعادة فتح استقبال العروض" : "إيقاف استقبال عروض جديدة"}
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

/** قرارات العميل على العرض: قبول، طلب تعديل، رفض */
export function ProposalDecision({ proposalId, canAccept, canRevise }: { proposalId: string; canAccept: boolean; canRevise: boolean }) {
  const [mode, setMode] = useState<null | "accept" | "reject" | "revise">(null);
  const [note, setNote] = useState("");
  const { pending, error, exec } = useAction();
  const labels = { accept: "تأكيد قبول العرض", reject: "تأكيد رفض العرض", revise: "إرسال طلب التعديل" };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {canAccept && (
          <button type="button" onClick={() => setMode("accept")} className={btn.primary} aria-pressed={mode === "accept"}>
            قبول العرض
          </button>
        )}
        {canRevise && (
          <button type="button" onClick={() => setMode("revise")} className={btn.outline} aria-pressed={mode === "revise"}>
            طلب تعديل
          </button>
        )}
        <button type="button" onClick={() => setMode("reject")} className={btn.danger} aria-pressed={mode === "reject"}>
          رفض
        </button>
      </div>
      {mode && (
        <div className="space-y-3 border border-line bg-sand p-4 rounded-lg">
          {mode === "accept" ? (
            <p className="text-sm leading-7 text-charcoal">بقبول هذا العرض تتوقف بقية العروض ويُبلَّغ أصحابها. الخطوة التالية إعداد الاتفاق وموافقة الطرفين عليه قبل الدفع والتنفيذ.</p>
          ) : null}
          <label htmlFor="decision-note" className={labelClass}>
            {mode === "revise" ? "ما الذي تريد تعديله؟" : mode === "reject" ? "سبب الرفض (اختياري، يظهر لمقدم الخدمة)" : "ملاحظة (اختياري)"}
          </label>
          <textarea id="decision-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass()} />
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => exec(() => decideProposal({ proposalId, action: mode, note }), (r) => r.ok && setMode(null))} className={mode === "reject" ? btn.danger : btn.dark}>
              {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
              {labels[mode]}
            </button>
            <button type="button" onClick={() => setMode(null)} className={btn.ghost}>
              تراجع
            </button>
          </div>
        </div>
      )}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function WithdrawProposal({ proposalId }: { proposalId: string }) {
  const [confirm, setConfirm] = useState(false);
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-2">
      {confirm ? (
        <div className="flex gap-2">
          <button type="button" disabled={pending} onClick={() => exec(() => withdrawProposal(proposalId))} className={btn.danger}>
            تأكيد سحب العرض
          </button>
          <button type="button" onClick={() => setConfirm(false)} className={btn.ghost}>
            تراجع
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirm(true)} className={btn.ghost}>
          سحب العرض
        </button>
      )}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

/** رسالة (سؤال أو رد) على العرض */
export function ProposalMessageForm({ proposalId }: { proposalId: string }) {
  const [state, dispatch, pending] = useActionState<RequestFormState, FormData>(async (prev, fd) => {
    const r = await sendProposalMessage(prev, fd);
    if (!r.errors) formRef.current?.reset();
    return r;
  }, {});
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} onSubmit={keepOnSubmit(dispatch)} className="space-y-2">
      <input type="hidden" name="proposalId" value={proposalId} />
      <label htmlFor={`msg-${proposalId}`} className="sr-only">
        رسالتك
      </label>
      <textarea id={`msg-${proposalId}`} name="body" rows={2} placeholder="اكتب سؤالك أو ردك…" className={inputClass(!!state.errors?.body)} />
      {(state.errors?.body || state.errors?.form) && <p className="text-xs text-danger">{state.errors.body ?? state.errors.form}</p>}
      <button type="submit" disabled={pending} className={btn.outline}>
        {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
        إرسال
      </button>
    </form>
  );
}

export function AdminRequestReview({ requestId, canPublish }: { requestId: string; canPublish: boolean }) {
  const [note, setNote] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {canPublish && (
          <button type="button" disabled={pending} onClick={() => exec(() => adminReviewRequest({ requestId, action: "publish" }), (r) => r.ok && setDone("نُشر الطلب"))} className={btn.primary}>
            نشر
          </button>
        )}
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="سبب الإلغاء" aria-label="سبب الإلغاء" className={`${inputClass()} max-w-xs`} />
        <button type="button" disabled={pending} onClick={() => exec(() => adminReviewRequest({ requestId, action: "cancel", note }), (r) => r.ok && setDone("أُلغي الطلب"))} className={btn.danger}>
          إلغاء
        </button>
      </div>
      {done && (
        <p role="status" className="flex items-center gap-1 text-xs text-ok">
          <CheckCircle2 aria-hidden className="size-3.5" /> {done}
        </p>
      )}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function ReviewRequiredToggle({ required }: { required: boolean }) {
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 text-sm text-charcoal">
        <input type="checkbox" defaultChecked={required} disabled={pending} onChange={(e) => exec(() => adminSetRequestReview({ required: e.currentTarget.checked }))} className="accent-gold" />
        مراجعة أولية للطلبات قبل نشرها لمقدمي الخدمة
      </label>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}
