"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, RefreshCw, Unlock } from "lucide-react";
import { btn } from "@/components/ui/controls";
import { ownerJobAction } from "@/lib/actions/jobs";

/** أزرار صاحب الإعلان حسب حالته: إغلاق، تجديد 30 يوماً، إعادة فتح */
export default function OwnerJobActions({ slug, status }: { slug: string; status: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const act = (a: "close" | "renew" | "reopen") =>
    start(async () => {
      if (a === "close" && !confirm("إغلاق الإعلان؟ لن يظهر للمهندسين، ويمكنك إعادة فتحه لاحقاً.")) return;
      const r = await ownerJobAction(slug, a);
      if (!r.ok) setErr(r.error);
      else router.refresh();
    });
  return (
    <>
      {(status === "published" || status === "expired") && (
        <button type="button" className={btn.outline} disabled={pending} onClick={() => act("renew")}>
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <RefreshCw aria-hidden className="size-4" />} تجديد 30 يوماً
        </button>
      )}
      {status === "closed" ? (
        <button type="button" className={btn.outline} disabled={pending} onClick={() => act("reopen")}>
          <Unlock aria-hidden className="size-4" /> إعادة فتح
        </button>
      ) : (
        status !== "rejected" && (
          <button type="button" className={btn.ghost} disabled={pending} onClick={() => act("close")}>
            <Lock aria-hidden className="size-4" /> إغلاق
          </button>
        )
      )}
      {err && (
        <p role="alert" className="w-full text-sm text-danger">
          {err}
        </p>
      )}
    </>
  );
}
