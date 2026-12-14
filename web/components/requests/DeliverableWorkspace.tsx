"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import AttachmentControl, { type UploadedFile } from "@/components/wizard/AttachmentControl";
import { openDeliverable, submitForQa } from "@/lib/actions/workflow";
import { deliverableKinds } from "@/lib/storage/file-kinds";
import { useAction } from "./useAction";
import { ErrorLine } from "./ActionPanels";
import { btn, inputClass, labelClass } from "@/components/ui/controls";

type Props = {
  requestId: string;
  open: { id: string; version: number; status: string; qaNote: string | null } | null;
  files: UploadedFile[];
  hint: string;
};

/** مساحة المهندس: إصدار المخرجات الحالي ورفع ملفاته وتقديمه للجودة */
export default function DeliverableWorkspace({ requestId, open, files: initial, hint }: Props) {
  const router = useRouter();
  const a = useAction();
  const [files, setFiles] = useState<UploadedFile[]>(initial);
  const [note, setNote] = useState("");

  if (!open) {
    return (
      <div>
        <p className="text-sm leading-7 text-muted">ابدأ إصدار مخرجات جديداً لرفع الملفات النهائية وتقديمها لمراجعة الجودة.</p>
        <button
          className={`${btn.dark} mt-4`}
          disabled={a.pending}
          onClick={() =>
            a.run(async () => {
              const r = await openDeliverable(requestId);
              if (r.ok) router.refresh();
              return r;
            })
          }
        >
          {a.pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
          بدء إصدار المخرجات
        </button>
        <ErrorLine error={a.error} />
      </div>
    );
  }

  const uploading = files.some((f) => f.status === "uploading");

  return (
    <div className="space-y-5">
      {open.status === "returned" && open.qaNote && (
        <div className="border-s-2 border-danger bg-danger-soft p-4 text-sm leading-7">
          <p className="font-semibold text-danger">ملاحظات الجودة على الإصدار {open.version}</p>
          <p className="mt-1 whitespace-pre-line text-charcoal">{open.qaNote}</p>
        </div>
      )}
      <AttachmentControl
        id={`deliv-${open.id}`}
        label={`ملفات الإصدار ${open.version}`}
        required={false}
        accept={deliverableKinds}
        slotKey="deliverable"
        deliverableId={open.id}
        files={files}
        onChange={(fn) => setFiles(fn)}
        ensureRequestId={async () => requestId}
      />
      <p className="text-xs leading-6 text-muted">{hint}</p>
      <div>
        <label htmlFor="qa-submit-note" className={labelClass}>
          ملاحظة للجودة <span className="text-xs font-normal text-muted">(اختياري)</span>
        </label>
        <textarea id="qa-submit-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass()} />
      </div>
      <button className={btn.primary} disabled={a.pending || uploading} onClick={() => a.run(() => submitForQa(open.id, note))}>
        {a.pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Send aria-hidden className="size-4 ltr:rotate-180" />}
        تقديم لمراجعة الجودة
      </button>
      <ErrorLine error={a.error} />
    </div>
  );
}
