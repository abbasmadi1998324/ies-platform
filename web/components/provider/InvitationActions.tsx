"use client";

import { Loader2 } from "lucide-react";
import { respondInvitation } from "@/lib/actions/provider";
import { useAction } from "@/components/requests/useAction";
import { btn } from "@/components/ui/controls";
import { ErrorText } from "@/components/auth/FormBits";

/** قبول دعوة الانضمام إلى فريق شركة أو رفضها */
export default function InvitationActions({ invitationId, company }: { invitationId: string; company: string }) {
  const a = useAction();
  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-2">
        <button
          className={`${btn.dark} text-xs`}
          disabled={a.pending}
          onClick={() => {
            if (confirm(`الانضمام إلى فريق «${company}»؟ ستظهر لك طلبات الشركة بحسب دورك.`)) a.run(() => respondInvitation({ invitationId, accept: true }));
          }}
        >
          {a.pending && <Loader2 aria-hidden className="size-3.5 animate-spin" />}
          قبول الدعوة
        </button>
        <button className={`${btn.ghost} text-xs`} disabled={a.pending} onClick={() => a.run(() => respondInvitation({ invitationId, accept: false }))}>
          رفض
        </button>
      </div>
      {a.error && (
        <div className="mt-2">
          <ErrorText>{a.error}</ErrorText>
        </div>
      )}
    </div>
  );
}
