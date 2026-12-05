"use client";

import { useState } from "react";
import { Loader2, Lock, Send } from "lucide-react";
import { sendMessage } from "@/lib/actions/wizard";
import { useAction } from "./useAction";
import { ErrorLine } from "./ActionPanels";
import { btn, inputClass } from "@/components/ui/controls";

export type MessageView = {
  id: string;
  body: string;
  sender: string;
  mine: boolean;
  internal: boolean;
  at: string;
  roleLabel: string;
};

export default function MessagesPanel({
  requestId,
  messages,
  canInternal,
  disabled,
}: {
  requestId: string;
  messages: MessageView[];
  canInternal: boolean;
  disabled?: string;
}) {
  const a = useAction();
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);

  return (
    <div>
      {messages.length === 0 ? (
        <p className="text-sm text-muted">لا توجد رسائل بعد.</p>
      ) : (
        <ul className="space-y-3">
          {messages.map((m) => (
            <li
              key={m.id}
              className={`max-w-[85%] border p-3.5 text-sm ${m.mine ? "ms-auto border-gold/40 bg-sand" : "border-charcoal/10 bg-white"} ${
                m.internal ? "border-dashed" : ""
              }`}
            >
              <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                <span className="font-semibold text-charcoal">{m.sender}</span>
                <span>{m.roleLabel}</span>
                {m.internal && (
                  <span className="flex items-center gap-1 text-charcoal">
                    <Lock aria-hidden className="size-3" /> داخلية
                  </span>
                )}
                <time className="ms-auto">{m.at}</time>
              </div>
              <p className="whitespace-pre-line leading-7 text-charcoal">{m.body}</p>
            </li>
          ))}
        </ul>
      )}

      {disabled ? (
        <p className="mt-5 text-xs text-muted">{disabled}</p>
      ) : (
        <div className="mt-5">
          <label htmlFor="msg" className="sr-only">
            رسالة جديدة
          </label>
          <textarea id="msg" rows={3} value={body} onChange={(e) => setBody(e.target.value)} className={inputClass()} placeholder="اكتب رسالتك…" maxLength={4000} />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            {canInternal ? (
              <label className="flex items-center gap-2 text-xs text-muted">
                <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} className="accent-gold" />
                ملاحظة داخلية (لا يراها العميل)
              </label>
            ) : (
              <span />
            )}
            <button
              className={btn.dark}
              disabled={a.pending || !body.trim()}
              onClick={() => a.run(() => sendMessage(requestId, body, internal ? "internal" : "client"), () => setBody(""))}
            >
              {a.pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Send aria-hidden className="size-4 ltr:rotate-180" />}
              إرسال
            </button>
          </div>
          <ErrorLine error={a.error} />
        </div>
      )}
    </div>
  );
}
