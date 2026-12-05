"use client";

import { useState, useTransition } from "react";

type Result = { ok: true } | { ok: false; error: string };

/** تشغيل إجراء خادم مع حالة انتظار ورسالة خطأ */
export function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function run(fn: () => Promise<Result>, onOk?: () => void) {
    setError(null);
    setDone(false);
    start(async () => {
      const res = await fn();
      if (!res.ok) setError(res.error);
      else {
        setDone(true);
        onOk?.();
      }
    });
  }

  return { pending, error, done, run, setError };
}
