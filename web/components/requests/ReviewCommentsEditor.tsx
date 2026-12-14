"use client";

import { useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteReviewComment, saveReviewComment, type ReviewCommentInput } from "@/lib/actions/outputs";
import { useAction } from "./useAction";
import { ErrorLine } from "./ActionPanels";
import { btn, inputClass, labelClass } from "@/components/ui/controls";
import { resolutionLabels, severityLabels, severityTone } from "@/lib/requests/review-labels";

export type CommentRow = {
  id: string;
  commentNo: number;
  discipline: string;
  drawingRef: string | null;
  description: string;
  severity: string;
  impact: string | null;
  recommendation: string | null;
  resolutionStatus: string;
};

const disciplines = ["معماري", "إنشائي", "كهربائي", "صحي", "ميكانيكي", "حريق", "موقع عام", "عام"];

const empty: ReviewCommentInput = {
  discipline: "",
  drawingRef: "",
  description: "",
  severity: "medium",
  impact: "",
  recommendation: "",
  resolutionStatus: "open",
};

export default function ReviewCommentsEditor({ requestId, rows, editable }: { requestId: string; rows: CommentRow[]; editable: boolean }) {
  const a = useAction();
  const del = useAction();
  const [form, setForm] = useState<ReviewCommentInput | null>(null);
  const set = (k: keyof ReviewCommentInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => (f ? { ...f, [k]: e.target.value } : f));

  return (
    <div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">لم تُسجّل ملاحظات بعد.</p>
      ) : (
        <ol className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="border border-line p-4 rounded-lg">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono font-bold text-charcoal">#{r.commentNo}</span>
                <span className="bg-sand px-2 py-0.5 text-charcoal">{r.discipline}</span>
                <span className={`px-2 py-0.5 ${severityTone[r.severity] ?? ""}`}>{severityLabels[r.severity] ?? r.severity}</span>
                <span className="text-muted">{resolutionLabels[r.resolutionStatus] ?? r.resolutionStatus}</span>
                {r.drawingRef && <span className="text-muted">المرجع: {r.drawingRef}</span>}
                {editable && (
                  <span className="ms-auto flex gap-1">
                    <button
                      aria-label={`تعديل الملاحظة ${r.commentNo}`}
                      className="p-1.5 text-muted hover:text-charcoal"
                      onClick={() =>
                        setForm({
                          id: r.id,
                          discipline: r.discipline,
                          drawingRef: r.drawingRef ?? "",
                          description: r.description,
                          severity: r.severity,
                          impact: r.impact ?? "",
                          recommendation: r.recommendation ?? "",
                          resolutionStatus: r.resolutionStatus,
                        })
                      }
                    >
                      <Pencil aria-hidden className="size-4" />
                    </button>
                    <button
                      aria-label={`حذف الملاحظة ${r.commentNo}`}
                      className="p-1.5 text-muted hover:text-danger"
                      disabled={del.pending}
                      onClick={() => confirm(`حذف الملاحظة ${r.commentNo}؟`) && del.run(() => deleteReviewComment(requestId, r.id))}
                    >
                      <Trash2 aria-hidden className="size-4" />
                    </button>
                  </span>
                )}
              </div>
              <p className="mt-2 whitespace-pre-line text-sm leading-7 text-charcoal">{r.description}</p>
              {r.impact && <p className="mt-1 text-xs leading-6 text-muted">الأثر: {r.impact}</p>}
              {r.recommendation && <p className="mt-1 text-xs leading-6 text-charcoal">التوصية: {r.recommendation}</p>}
            </li>
          ))}
        </ol>
      )}
      <ErrorLine error={del.error} />

      {editable && !form && (
        <button className={`${btn.outline} mt-4`} onClick={() => setForm({ ...empty })}>
          <Plus aria-hidden className="size-4" /> إضافة ملاحظة
        </button>
      )}

      {editable && form && (
        <div className="mt-5 border border-ies-gold/40 bg-sand/50 p-5 rounded-lg">
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="c-disc" className={labelClass}>
                التخصص
              </label>
              <input id="c-disc" list="c-discs" value={form.discipline} onChange={set("discipline")} className={inputClass()} />
              <datalist id="c-discs">
                {disciplines.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor="c-ref" className={labelClass}>
                مرجع اللوحة
              </label>
              <input id="c-ref" value={form.drawingRef} onChange={set("drawingRef")} className={inputClass()} />
            </div>
            <div>
              <label htmlFor="c-sev" className={labelClass}>
                الأهمية
              </label>
              <select id="c-sev" value={form.severity} onChange={set("severity")} className={inputClass()}>
                {Object.entries(severityLabels).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="c-res" className={labelClass}>
                حالة المعالجة
              </label>
              <select id="c-res" value={form.resolutionStatus} onChange={set("resolutionStatus")} className={inputClass()}>
                {Object.entries(resolutionLabels).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="c-desc" className={labelClass}>
                وصف الملاحظة
              </label>
              <textarea id="c-desc" rows={3} value={form.description} onChange={set("description")} className={inputClass()} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="c-impact" className={labelClass}>
                الأثر المحتمل
              </label>
              <textarea id="c-impact" rows={2} value={form.impact} onChange={set("impact")} className={inputClass()} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="c-rec" className={labelClass}>
                التوصية
              </label>
              <textarea id="c-rec" rows={2} value={form.recommendation} onChange={set("recommendation")} className={inputClass()} />
            </div>
          </div>
          <div className="mt-5 flex gap-3">
            <button className={btn.dark} disabled={a.pending} onClick={() => a.run(() => saveReviewComment(requestId, form), () => setForm(null))}>
              {a.pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
              حفظ الملاحظة
            </button>
            <button className={btn.ghost} onClick={() => setForm(null)}>
              إلغاء
            </button>
          </div>
          <ErrorLine error={a.error} />
        </div>
      )}
    </div>
  );
}
