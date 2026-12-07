"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import { submitForReview } from "@/lib/actions/provider";
import { btn } from "@/components/ui/controls";
import { ErrorText } from "@/components/auth/FormBits";

export default function SubmitReview({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <button
        type="button"
        disabled={disabled || pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await submitForReview();
            if (!r.ok) setError(r.error);
            else router.refresh();
          })
        }
        className={`${btn.primary} px-6 py-3`}
      >
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Send aria-hidden className="size-4 ltr:rotate-180" />}
        إرسال الملف للمراجعة
      </button>
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  );
}
