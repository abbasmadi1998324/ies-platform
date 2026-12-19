"use client";

import { useState, useTransition } from "react";
import { Flag, Loader2 } from "lucide-react";
import { btn, inputClass } from "@/components/ui/controls";
import { reportJob } from "@/lib/actions/jobs";
import { REPORT_REASONS, type ReportReason } from "@/lib/jobs/core";

/** إبلاغ عن إعلان مشبوه — مفتوح للزوار */
export default function ReportJob({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | "">("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  if (msg?.ok) return <p className="text-sm text-ok">شكراً، وصل بلاغك وستراجعه الإدارة.</p>;
  if (!open)
    return (
      <button type="button" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-danger" onClick={() => setOpen(true)}>
        <Flag aria-hidden className="size-4" /> الإبلاغ عن الإعلان
      </button>
    );
  return (
    <form
      className="space-y-3 rounded-lg border border-line p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!reason) return setMsg({ ok: false, text: "اختر سبب الإبلاغ." });
        start(async () => {
          const r = await reportJob(slug, reason, note);
          setMsg(r.ok ? { ok: true, text: "" } : { ok: false, text: r.error });
        });
      }}
    >
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-heading">سبب الإبلاغ</legend>
        <div className="space-y-1.5">
          {(Object.keys(REPORT_REASONS) as ReportReason[]).map((k) => (
            <label key={k} className="flex items-center gap-2 text-sm text-charcoal">
              <input type="radio" name="reason" value={k} checked={reason === k} onChange={() => setReason(k)} className="accent-[var(--color-primary)]" />
              {REPORT_REASONS[k]}
            </label>
          ))}
        </div>
      </fieldset>
      <textarea className={inputClass()} rows={2} maxLength={500} placeholder="تفاصيل (اختياري)" value={note} onChange={(e) => setNote(e.target.value)} />
      {msg && !msg.ok && (
        <p role="alert" className="text-sm text-danger">
          {msg.text}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className={btn.danger} disabled={pending}>
          {pending && <Loader2 aria-hidden className="size-4 animate-spin" />} إرسال البلاغ
        </button>
        <button type="button" className={btn.ghost} onClick={() => setOpen(false)}>
          إلغاء
        </button>
      </div>
    </form>
  );
}
