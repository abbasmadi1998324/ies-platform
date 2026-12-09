"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Paperclip, Upload, X } from "lucide-react";
import {
  answerWorkItem,
  archiveWorkspaceFile,
  authorizeStart,
  closeWorkItem,
  addDisputeStatement,
  decideFinalDelivery,
  decideSubmission,
  finishWorkspaceUpload,
  openDispute,
  rateCounterparty,
  submitFinalDelivery,
  withdrawDispute,
  openWorkItem,
  sendWorkspaceMessage,
  startExecution,
  startStage,
  startWorkspaceUpload,
  submitStage,
} from "@/lib/actions/workspace";
import { directUpload } from "@/components/uploads/directUpload";
import { btn, inputClass, labelClass } from "@/components/ui/controls";
import { ErrorText } from "@/components/auth/FormBits";

type Result = { ok: true } | { ok: false; error: string };
export type StageOption = { id: string; label: string };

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

/* ───────────── إرفاق ملفات (رفع مباشر ثم الربط عند الإرسال) ───────────── */

function useAttachments(workspaceId: string, stageId?: string, purpose?: "dispute") {
  const [files, setFiles] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function add(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    setError(null);
    for (const file of Array.from(list)) {
      try {
        const r = await directUpload(file, () => startWorkspaceUpload({ workspaceId, name: file.name, size: file.size, stageId, purpose }), finishWorkspaceUpload);
        setFiles((f) => [...f, { id: r.id, name: r.name }]);
      } catch (e) {
        setError(`${file.name}: ${e instanceof Error ? e.message : "تعذّر رفع الملف."}`);
        break;
      }
    }
    setBusy(false);
  }
  return { files, busy, error, add, clear: () => setFiles([]), remove: (id: string) => setFiles((f) => f.filter((x) => x.id !== id)) };
}

function Attach({ att, accept, testId }: { att: ReturnType<typeof useAttachments>; accept: string; testId: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-2">
      <label className={`${btn.ghost} cursor-pointer border border-dashed border-charcoal/20`}>
        {att.busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Paperclip aria-hidden className="size-4" />}
        {att.busy ? "جارٍ رفع الملف…" : "إرفاق ملفات"}
        <input
          ref={ref}
          type="file"
          multiple
          accept={accept}
          className="sr-only"
          disabled={att.busy}
          data-testid={testId}
          onChange={async (e) => {
            await att.add(e.currentTarget.files);
            if (ref.current) ref.current.value = "";
          }}
        />
      </label>
      {att.files.length > 0 && (
        <ul className="flex flex-wrap gap-2 text-xs">
          {att.files.map((f) => (
            <li key={f.id} className="flex items-center gap-1 border border-charcoal/15 bg-sand px-2 py-1">
              {f.name}
              <button type="button" onClick={() => att.remove(f.id)} aria-label={`إزالة ${f.name} من المرفقات`} className="text-muted hover:text-danger">
                <X aria-hidden className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {att.error && <ErrorText>{att.error}</ErrorText>}
    </div>
  );
}

/* ───────────── بدء العمل ───────────── */

export function AuthorizeStart({ workspaceId }: { workspaceId: string }) {
  const [confirm, setConfirm] = useState(false);
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-3 border border-charcoal/15 bg-sand p-4">
      <label className="flex items-start gap-3 text-sm leading-7 text-charcoal">
        <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-1.5 size-4 accent-gold" />
        <span>أسمح لمقدم الخدمة ببدء العمل وفق النسخة السارية من الاتفاق. أعلم أن الدفع الإلكتروني غير مفعّل في المنصة حالياً، وأن المنصة لا تحصّل أي مبلغ ولا تسجّل الطلب مدفوعاً.</span>
      </label>
      <button type="button" disabled={pending || !confirm} onClick={() => exec(() => authorizeStart({ workspaceId, confirm }))} className={btn.dark}>
        <Spin on={pending} /> السماح ببدء العمل
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function StartExecution({ workspaceId }: { workspaceId: string }) {
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-2">
      <button type="button" disabled={pending} onClick={() => exec(() => startExecution({ workspaceId }))} className={btn.dark}>
        <Spin on={pending} /> بدء التنفيذ
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

/* ───────────── المراحل ───────────── */

export function StartStage({ workspaceId, stageId }: { workspaceId: string; stageId: string }) {
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-2">
      <button type="button" disabled={pending} onClick={() => exec(() => startStage({ workspaceId, stageId }))} className={btn.outline}>
        <Spin on={pending} /> بدء هذه المرحلة
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function SubmitStage({ workspaceId, stageId, accept }: { workspaceId: string; stageId: string; accept: string }) {
  const [note, setNote] = useState("");
  const att = useAttachments(workspaceId, stageId);
  const { pending, error, exec } = useAction();
  return (
    <details className="border border-charcoal/15 p-4">
      <summary className="cursor-pointer text-sm font-semibold text-charcoal">تسليم المرحلة للمراجعة</summary>
      <div className="mt-4 space-y-3">
        <label htmlFor={`submit-note-${stageId}`} className={labelClass}>
          ملخص ما سلّمته
        </label>
        <textarea id={`submit-note-${stageId}`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass()} />
        <Attach att={att} accept={accept} testId={`submit-file-${stageId}`} />
        <button
          type="button"
          disabled={pending || att.busy}
          onClick={() => exec(() => submitStage({ workspaceId, stageId, note, fileIds: att.files.map((f) => f.id) }), () => (setNote(""), att.clear()))}
          className={btn.dark}
        >
          <Spin on={pending} /> تسليم للعميل
        </button>
        {error && <ErrorText>{error}</ErrorText>}
      </div>
    </details>
  );
}

export function DecideSubmission({ workspaceId, submissionId }: { workspaceId: string; submissionId: string }) {
  const [mode, setMode] = useState<null | "reject">(null);
  const [note, setNote] = useState("");
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-3">
      {mode === null ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={pending} onClick={() => exec(() => decideSubmission({ workspaceId, submissionId, decision: "approve" }))} className={btn.dark}>
            <Spin on={pending} /> اعتماد المرحلة
          </button>
          <button type="button" onClick={() => setMode("reject")} className={btn.outline}>
            طلب تعديل على التسليم
          </button>
        </div>
      ) : (
        <div className="space-y-2 border border-danger/25 bg-danger/5 p-3">
          <label htmlFor={`reject-${submissionId}`} className={labelClass}>
            ما المطلوب تعديله
          </label>
          <textarea id={`reject-${submissionId}`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass()} />
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => exec(() => decideSubmission({ workspaceId, submissionId, decision: "reject", note }))} className={btn.danger}>
              <Spin on={pending} /> إرسال طلب التعديل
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

/* ───────────── طلبات التوضيح والتعديل ───────────── */

export function OpenWorkItem({ workspaceId, stages, changesLeft, started, accept }: { workspaceId: string; stages: StageOption[]; changesLeft: number; started: boolean; accept: string }) {
  const [kind, setKind] = useState<"clarification" | "change">("clarification");
  const [body, setBody] = useState("");
  const [stageId, setStageId] = useState("");
  const att = useAttachments(workspaceId);
  const { pending, error, exec } = useAction();
  return (
    <details className="border border-charcoal/15 p-4">
      <summary className="cursor-pointer text-sm font-semibold text-charcoal">طلب توضيح أو تعديل جديد</summary>
      <div className="mt-4 space-y-3">
        <fieldset className="flex flex-wrap gap-4 text-sm">
          <legend className="sr-only">نوع الطلب</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="item-kind" checked={kind === "clarification"} onChange={() => setKind("clarification")} className="accent-gold" /> طلب توضيح
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="item-kind" checked={kind === "change"} onChange={() => setKind("change")} disabled={!started} className="accent-gold" /> طلب تعديل (المتبقي من المشمول: {changesLeft})
          </label>
        </fieldset>
        <label htmlFor="item-stage" className={labelClass}>
          المرحلة المعنية (اختياري)
        </label>
        <select id="item-stage" value={stageId} onChange={(e) => setStageId(e.target.value)} className={inputClass()}>
          <option value="">— عام —</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <label htmlFor="item-body" className={labelClass}>
          التفاصيل
        </label>
        <textarea id="item-body" rows={3} value={body} onChange={(e) => setBody(e.target.value)} className={inputClass()} />
        <Attach att={att} accept={accept} testId="item-file" />
        <button
          type="button"
          disabled={pending || att.busy}
          onClick={() => exec(() => openWorkItem({ workspaceId, kind, body, stageId: stageId || undefined, fileIds: att.files.map((f) => f.id) }), () => (setBody(""), att.clear()))}
          className={btn.dark}
        >
          <Spin on={pending} /> إرسال الطلب
        </button>
        {error && <ErrorText>{error}</ErrorText>}
      </div>
    </details>
  );
}

export function AnswerWorkItem({ workspaceId, itemId, accept }: { workspaceId: string; itemId: string; accept: string }) {
  const [response, setResponse] = useState("");
  const att = useAttachments(workspaceId);
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-2">
      <label htmlFor={`answer-${itemId}`} className={labelClass}>
        ردك
      </label>
      <textarea id={`answer-${itemId}`} rows={2} value={response} onChange={(e) => setResponse(e.target.value)} className={inputClass()} />
      <Attach att={att} accept={accept} testId={`answer-file-${itemId}`} />
      <button type="button" disabled={pending || att.busy} onClick={() => exec(() => answerWorkItem({ workspaceId, itemId, response, fileIds: att.files.map((f) => f.id) }), () => (setResponse(""), att.clear()))} className={btn.dark}>
        <Spin on={pending} /> إرسال الرد
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function CloseWorkItem({ workspaceId, itemId }: { workspaceId: string; itemId: string }) {
  const [mode, setMode] = useState<null | "reopen">(null);
  const [note, setNote] = useState("");
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-2">
      {mode === null ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={pending} onClick={() => exec(() => closeWorkItem({ workspaceId, itemId, decision: "accept" }))} className={btn.dark}>
            <Spin on={pending} /> قبول الرد
          </button>
          <button type="button" onClick={() => setMode("reopen")} className={btn.outline}>
            الرد غير كافٍ
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <label htmlFor={`reopen-${itemId}`} className={labelClass}>
            لماذا الرد غير كافٍ
          </label>
          <textarea id={`reopen-${itemId}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass()} />
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => exec(() => closeWorkItem({ workspaceId, itemId, decision: "reopen", note }))} className={btn.danger}>
              <Spin on={pending} /> إعادة فتح الطلب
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

/* ───────────── المحادثة ───────────── */

export function MessageComposer({ workspaceId, stages, accept }: { workspaceId: string; stages: StageOption[]; accept: string }) {
  const [body, setBody] = useState("");
  const [stageId, setStageId] = useState("");
  const att = useAttachments(workspaceId, stageId || undefined);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const send = () =>
    start(async () => {
      setError(null);
      const fd = new FormData();
      fd.set("workspaceId", workspaceId);
      fd.set("body", body);
      if (stageId) fd.set("stageId", stageId);
      att.files.forEach((f) => fd.append("fileId", f.id));
      try {
        const r = await sendWorkspaceMessage({}, fd);
        if (r.error) setError(r.error);
        else {
          setBody("");
          att.clear();
          router.refresh();
        }
      } catch {
        setError("تعذّر الاتصال بالخادم. حاول مجدداً.");
      }
    });
  return (
    <div className="space-y-2 border-t border-charcoal/10 pt-4">
      <label htmlFor="ws-message" className="sr-only">
        رسالتك
      </label>
      <textarea id="ws-message" rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="اكتب رسالتك…" className={inputClass()} />
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="ws-message-stage" className="text-sm text-muted">
          ربط بمرحلة:
        </label>
        <select id="ws-message-stage" value={stageId} onChange={(e) => setStageId(e.target.value)} className={`${inputClass()} w-auto`}>
          <option value="">— عام —</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      <Attach att={att} accept={accept} testId="message-file" />
      <button type="button" disabled={pending || att.busy} onClick={send} className={btn.dark}>
        <Spin on={pending} /> إرسال
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

/* ───────────── الملفات ───────────── */

export function WorkspaceUploader({ workspaceId, stages, accept, hint }: { workspaceId: string; stages: StageOption[]; accept: string; hint: string }) {
  const router = useRouter();
  const [stageId, setStageId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    setError(null);
    for (const file of Array.from(list)) {
      try {
        await directUpload(file, () => startWorkspaceUpload({ workspaceId, name: file.name, size: file.size, stageId: stageId || undefined, standalone: true }), finishWorkspaceUpload);
      } catch (e) {
        setError(`${file.name}: ${e instanceof Error ? e.message : "تعذّر رفع الملف."}`);
        break;
      }
    }
    setBusy(false);
    if (ref.current) ref.current.value = "";
    router.refresh();
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="ws-upload-stage" className="text-sm text-muted">
          المرحلة:
        </label>
        <select id="ws-upload-stage" value={stageId} onChange={(e) => setStageId(e.target.value)} className={`${inputClass()} w-auto`}>
          <option value="">— عام —</option>
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <label className={`${btn.outline} cursor-pointer`}>
          {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Upload aria-hidden className="size-4" />}
          {busy ? "جارٍ الرفع…" : "رفع ملفات"}
          <input ref={ref} type="file" multiple accept={accept} className="sr-only" disabled={busy} onChange={(e) => upload(e.currentTarget.files)} data-testid="ws-file" />
        </label>
      </div>
      <p className="text-xs text-muted">{hint}</p>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function ArchiveWsFile({ workspaceId, fileId }: { workspaceId: string; fileId: string }) {
  const { pending, error, exec } = useAction();
  return (
    <span className="inline-flex flex-col">
      <button type="button" disabled={pending} onClick={() => exec(() => archiveWorkspaceFile({ workspaceId, fileId }))} className="text-xs text-muted underline hover:text-danger">
        إخفاء
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </span>
  );
}

/* ═════════════ الجزء الثالث: التسليم النهائي والإكمال والتقييم والنزاعات ═════════════ */

export function FinalDelivery({ workspaceId, accept }: { workspaceId: string; accept: string }) {
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState(false);
  const att = useAttachments(workspaceId);
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-3 border border-charcoal/15 bg-sand p-4" data-testid="final-delivery-form">
      <label htmlFor="final-note" className={labelClass}>
        ملخص التسليم النهائي وما يشمله
      </label>
      <textarea id="final-note" rows={4} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass()} />
      <Attach att={att} accept={accept} testId="final-file" />
      <label className="flex items-start gap-3 text-sm leading-7 text-charcoal">
        <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-1.5 size-4 accent-gold" data-testid="final-confirm" />
        <span>أقرّ بأن هذا التسليم يشمل جميع المخرجات المتفق عليها في النسخة السارية من الاتفاق، وأنه يُعرض على العميل للقبول أو طلب التعديل.</span>
      </label>
      <button
        type="button"
        disabled={pending || att.busy || !confirm}
        onClick={() => exec(() => submitFinalDelivery({ workspaceId, note, fileIds: att.files.map((f) => f.id), confirm }), () => (setNote(""), att.clear(), setConfirm(false)))}
        className={btn.dark}
      >
        <Spin on={pending} /> التسليم النهائي للعميل
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function DecideFinal({ workspaceId, submissionId, changesLeft }: { workspaceId: string; submissionId: string; changesLeft: number }) {
  const [mode, setMode] = useState<"accept" | "revise">("accept");
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState(false);
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-3 border border-gold/40 bg-gold/5 p-4" data-testid="final-decision">
      <fieldset className="flex flex-wrap gap-4 text-sm">
        <legend className="sr-only">قرارك</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="final-mode" checked={mode === "accept"} onChange={() => setMode("accept")} className="accent-gold" /> قبول التسليم وإكمال الطلب
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="final-mode" checked={mode === "revise"} onChange={() => setMode("revise")} className="accent-gold" /> طلب تعديل (المتبقي من المشمول: {changesLeft})
        </label>
      </fieldset>
      <label htmlFor="final-decision-note" className={labelClass}>
        {mode === "accept" ? "ملاحظة (اختياري)" : "ما التعديلات المطلوبة ولماذا"}
      </label>
      <textarea id="final-decision-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass()} />
      {mode === "accept" && (
        <label className="flex items-start gap-3 text-sm leading-7 text-charcoal">
          <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} className="mt-1.5 size-4 accent-gold" data-testid="accept-confirm" />
          <span>راجعت التسليم النهائي وأقبله. أعلم أن الطلب سيُغلق مكتملاً ولن يمكن طلب تعديلات بعده.</span>
        </label>
      )}
      <button
        type="button"
        disabled={pending || (mode === "accept" && !confirm)}
        onClick={() => exec(() => decideFinalDelivery({ workspaceId, submissionId, decision: mode, note, confirm: mode === "accept" ? confirm : undefined }))}
        className={mode === "accept" ? btn.dark : btn.danger}
      >
        <Spin on={pending} /> {mode === "accept" ? "قبول التسليم النهائي" : "إرسال طلب التعديل"}
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function RateForm({ workspaceId, target }: { workspaceId: string; target: string }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-3" data-testid="rate-form">
      <fieldset className="flex flex-wrap gap-2 text-sm">
        <legend className="mb-2 text-sm font-semibold text-charcoal">تقييمك لـ{target}</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={`flex cursor-pointer items-center gap-1 border px-3 py-1.5 ${rating === n ? "border-gold bg-gold/10" : "border-charcoal/15"}`}>
            <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
            {n} / 5
          </label>
        ))}
      </fieldset>
      <label htmlFor="rate-comment" className={labelClass}>
        تعليق (اختياري)
      </label>
      <textarea id="rate-comment" rows={2} value={comment} onChange={(e) => setComment(e.target.value)} className={inputClass()} />
      <button type="button" disabled={pending || !rating} onClick={() => exec(() => rateCounterparty({ workspaceId, rating, comment }))} className={btn.dark}>
        <Spin on={pending} /> إرسال التقييم
      </button>
      <p className="text-xs text-muted">التقييم نهائي: لا يتكرر ولا يُعدَّل بعد إرساله.</p>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function OpenDisputeForm({
  workspaceId,
  allowDispute,
  categories,
  accept,
}: {
  workspaceId: string;
  allowDispute: boolean;
  categories: { value: string; label: string }[];
  accept: string;
}) {
  const [kind, setKind] = useState<"dispute" | "complaint">(allowDispute ? "dispute" : "complaint");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [desiredOutcome, setDesired] = useState("");
  const att = useAttachments(workspaceId, undefined, "dispute");
  const { pending, error, exec } = useAction();
  return (
    <details className="border border-danger/25 p-4">
      <summary className="cursor-pointer text-sm font-semibold text-charcoal">{allowDispute ? "فتح نزاع أو تقديم شكوى" : "تقديم شكوى"}</summary>
      <div className="mt-4 space-y-3">
        {allowDispute && (
          <fieldset className="space-y-2 text-sm">
            <legend className="sr-only">النوع</legend>
            <label className="flex items-start gap-2">
              <input type="radio" name="dispute-kind" checked={kind === "dispute"} onChange={() => setKind("dispute")} className="mt-1.5 accent-gold" />
              <span>نزاع: يُجمّد الطلب (لا تسليم ولا قبول ولا تعديل) حتى تصدر الإدارة قرارها.</span>
            </label>
            <label className="flex items-start gap-2">
              <input type="radio" name="dispute-kind" checked={kind === "complaint"} onChange={() => setKind("complaint")} className="mt-1.5 accent-gold" />
              <span>شكوى: تُرفع للإدارة دون تجميد العمل.</span>
            </label>
          </fieldset>
        )}
        <label htmlFor="dispute-category" className={labelClass}>
          السبب
        </label>
        <select id="dispute-category" value={category} onChange={(e) => setCategory(e.target.value)} className={inputClass()}>
          <option value="">— اختر —</option>
          {categories.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <label htmlFor="dispute-description" className={labelClass}>
          ماذا حدث ومتى (بالتفصيل)
        </label>
        <textarea id="dispute-description" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass()} />
        <label htmlFor="dispute-outcome" className={labelClass}>
          ما الحل الذي تطلبه (اختياري)
        </label>
        <textarea id="dispute-outcome" rows={2} value={desiredOutcome} onChange={(e) => setDesired(e.target.value)} className={inputClass()} />
        <Attach att={att} accept={accept} testId="dispute-file" />
        <p className="text-xs text-muted">الأدلة المرفقة تُحفظ ولا يمكن حذفها أو تعديلها بعد ربطها بالنزاع، حتى من الإدارة.</p>
        <button
          type="button"
          disabled={pending || att.busy}
          onClick={() => exec(() => openDispute({ workspaceId, kind, category, description, desiredOutcome, fileIds: att.files.map((f) => f.id) }), () => (setDescription(""), setDesired(""), att.clear()))}
          className={btn.danger}
        >
          <Spin on={pending} /> {kind === "dispute" ? "فتح النزاع" : "تقديم الشكوى"}
        </button>
        {error && <ErrorText>{error}</ErrorText>}
      </div>
    </details>
  );
}

export function DisputeStatement({ workspaceId, disputeId, accept }: { workspaceId: string; disputeId: string; accept: string }) {
  const [body, setBody] = useState("");
  const att = useAttachments(workspaceId, undefined, "dispute");
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-2">
      <label htmlFor={`statement-${disputeId}`} className={labelClass}>
        إفادتك
      </label>
      <textarea id={`statement-${disputeId}`} rows={3} value={body} onChange={(e) => setBody(e.target.value)} className={inputClass()} />
      <Attach att={att} accept={accept} testId={`statement-file-${disputeId}`} />
      <button type="button" disabled={pending || att.busy} onClick={() => exec(() => addDisputeStatement({ disputeId, body, fileIds: att.files.map((f) => f.id) }), () => (setBody(""), att.clear()))} className={btn.dark}>
        <Spin on={pending} /> إضافة الإفادة
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}

export function WithdrawDispute({ disputeId, label }: { disputeId: string; label: string }) {
  const [sure, setSure] = useState(false);
  const { pending, error, exec } = useAction();
  return (
    <div className="space-y-2">
      {!sure ? (
        <button type="button" onClick={() => setSure(true)} className={btn.ghost}>
          سحب {label}
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>تأكيد سحب {label}؟</span>
          <button type="button" disabled={pending} onClick={() => exec(() => withdrawDispute({ disputeId }))} className={btn.danger}>
            <Spin on={pending} /> نعم، سحب
          </button>
          <button type="button" onClick={() => setSure(false)} className={btn.ghost}>
            تراجع
          </button>
        </div>
      )}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}
