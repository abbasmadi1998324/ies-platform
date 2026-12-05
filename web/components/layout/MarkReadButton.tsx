"use client";

import { Loader2 } from "lucide-react";
import { markNotificationsRead } from "@/lib/actions/workflow";
import { useAction } from "@/components/requests/useAction";
import { btn } from "@/components/ui/controls";

export default function MarkReadButton() {
  const a = useAction();
  return (
    <button className={`${btn.ghost} text-xs`} disabled={a.pending} onClick={() => a.run(() => markNotificationsRead())}>
      {a.pending && <Loader2 aria-hidden className="size-3.5 animate-spin" />}
      تعليم الكل كمقروء
    </button>
  );
}
