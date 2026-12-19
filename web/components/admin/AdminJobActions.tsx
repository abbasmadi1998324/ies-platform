"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, EyeOff, Loader2, X } from "lucide-react";
import { btn, inputClass } from "@/components/ui/controls";
import { adminReviewJob } from "@/lib/actions/jobs";

/** قرار الإدارة على إعلان: نشر، رفض بسبب، إخفاء، أو مسح الإبلاغات */
export default function AdminJobActions({ id, status, reports }: { id: string; status: string; reports: number }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const act = (d: "publish" | "reject" | "close" | "clear_reports") =>
    start(async () => {
      setErr(null);
      const r = await adminReviewJob(id, d, note);
      if (!r.ok) setErr(r.error);
      else {
        setNote("");
        router.refresh();
      }
    });
  return (
    <div className="space-y-2">
      <input className={inputClass()} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="سبب الرفض أو الإخفاء (يظهر لصاحب الإعلان)" />
      <div className="flex flex-wrap gap-2">
        {status !== "published" && (
          <button type="button" className={btn.primary} disabled={pending} onClick={() => act("publish")}>
            {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Check aria-hidden className="size-4" />} نشر
          </button>
        )}
        {status === "pending" && (
          <button type="button" className={btn.danger} disabled={pending} onClick={() => act("reject")}>
            <X aria-hidden className="size-4" /> رفض
          </button>
        )}
        {status === "published" && (
          <button type="button" className={btn.danger} disabled={pending} onClick={() => act("close")}>
            <EyeOff aria-hidden className="size-4" /> إخفاء
          </button>
        )}
        {reports > 0 && (
          <button type="button" className={btn.ghost} disabled={pending} onClick={() => act("clear_reports")}>
            مسح الإبلاغات
          </button>
        )}
      </div>
      {err && (
        <p role="alert" className="text-sm text-danger">
          {err}
        </p>
      )}
    </div>
  );
}
