"use client";

import { useState, useTransition } from "react";
import { Loader2, PencilLine } from "lucide-react";
import { btn } from "@/components/ui/controls";
import { reopenContract } from "@/lib/actions/contracts";

/** فتح العقد الصادر للتعديل — يصدر بعدها كنسخة جديدة وتبقى النسخ السابقة محفوظة */
export default function ReopenButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!confirming) {
    return (
      <button type="button" className={btn.outline} onClick={() => setConfirming(true)}>
        <PencilLine className="size-4" /> تعديل العقد
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-2 border border-line bg-white p-3 text-sm rounded-lg">
      <p className="text-muted">سيُفتح العقد للتعديل، وعند إصداره مجدداً تُحفظ نسخة جديدة. النسخ السابقة تبقى كما هي.</p>
      <div className="flex gap-2">
        <button
          type="button"
          className={btn.dark}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await reopenContract(id);
              if (!res.ok) setError(res.error);
            })
          }
        >
          {pending && <Loader2 className="size-4 animate-spin" />} متابعة
        </button>
        <button type="button" className={btn.ghost} onClick={() => setConfirming(false)}>
          إلغاء
        </button>
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
