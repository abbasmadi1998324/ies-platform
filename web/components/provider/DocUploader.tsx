"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Upload } from "lucide-react";
import { btn, inputClass, labelClass } from "@/components/ui/controls";
import { ErrorText } from "@/components/auth/FormBits";
import { finishProviderDocUpload, startProviderDocUpload } from "@/lib/actions/uploads";
import { directUpload } from "@/components/uploads/directUpload";

export default function DocUploader({ kinds }: { kinds: Record<string, string> }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  async function onSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setError(null);
    const fd = new FormData(ev.currentTarget);
    if (!(fd.get("file") instanceof File) || !(fd.get("file") as File).size) return setError("اختر الملف.");
    setBusy(true);
    try {
      const file = fd.get("file") as File;
      const kind = String(fd.get("kind") ?? "");
      await directUpload(file, () => startProviderDocUpload({ kind, name: file.name, size: file.size }), finishProviderDocUpload);
      formRef.current?.reset();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر رفع الملف.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
      <div>
        <label htmlFor="kind" className={labelClass}>
          نوع الوثيقة
        </label>
        <select id="kind" name="kind" className={inputClass()} defaultValue={Object.keys(kinds)[0]}>
          {Object.entries(kinds).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="file" className={labelClass}>
          الملف (PDF أو صورة، حتى 10 ميغابايت)
        </label>
        <input id="file" name="file" type="file" accept=".pdf,.jpg,.jpeg,.png" className="block w-full text-sm file:me-3 file:border-0 file:bg-sand file:px-4 file:py-2.5 file:text-sm file:text-charcoal" />
      </div>
      <button type="submit" disabled={busy} className={`${btn.dark} py-3`}>
        {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Upload aria-hidden className="size-4" />}
        رفع
      </button>
      {error && (
        <div className="sm:col-span-3">
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </form>
  );
}
