"use client";

import { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, Loader2, Paperclip, X } from "lucide-react";
import { finishUpload, removeDocument, startUpload } from "@/lib/actions/files";
import { acceptAttr, acceptLabel } from "@/lib/storage/file-kinds";
import type { FileKind } from "@/lib/services/form-types";

export type UploadedFile = {
  key: string;
  documentId?: string;
  versionId?: string;
  name: string;
  size: number;
  status: "uploading" | "ready" | "error";
  progress?: number;
  error?: string;
};

type Props = {
  id: string;
  label: string;
  required: boolean;
  accept: FileKind[];
  slotKey: string;
  files: UploadedFile[];
  onChange: (updater: (files: UploadedFile[]) => UploadedFile[]) => void;
  ensureRequestId: () => Promise<string | null>;
  deliverableId?: string;
  error?: string;
  disabled?: boolean;
  maxFiles?: number;
  hint?: string;
};

export const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} م.ب` : `${Math.max(1, Math.round(bytes / 1024))} ك.ب`;

function putWithProgress(url: string, file: File, headers: Record<string, string>, onProgress: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(xhr.responseText || `HTTP ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("انقطع الاتصال أثناء الرفع"));
    xhr.send(file);
  });
}

export default function AttachmentControl(props: Props) {
  const { id, label, required, accept, slotKey, files, onChange, ensureRequestId, deliverableId, error, disabled, maxFiles, hint } = props;
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const visible = files.filter((f) => f.status !== "error" || f.error);

  const patch = (key: string, p: Partial<UploadedFile>) => onChange((list) => list.map((f) => (f.key === key ? { ...f, ...p } : f)));

  async function upload(file: File) {
    const key = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    onChange((list) => [...list, { key, name: file.name, size: file.size, status: "uploading", progress: 0 }]);
    try {
      const requestId = await ensureRequestId();
      if (!requestId) throw new Error("تعذّر حفظ المسودة قبل الرفع.");
      const started = await startUpload({ requestId, slotKey, name: file.name, size: file.size, deliverableId });
      if (!started.ok) throw new Error(started.error);
      patch(key, { documentId: started.documentId, versionId: started.versionId });
      await putWithProgress(started.target.url, file, started.target.headers, (p) => patch(key, { progress: p }));
      const done = await finishUpload(started.versionId);
      if (!done.ok) throw new Error(done.error);
      if (done.status !== "ready") throw new Error(done.reason ?? "رُفض الملف");
      patch(key, { status: "ready", progress: 100 });
    } catch (e) {
      patch(key, { status: "error", error: e instanceof Error ? e.message : "فشل الرفع" });
    }
  }

  function pick(list: FileList | null) {
    if (!list) return;
    const room = maxFiles ? Math.max(0, maxFiles - files.filter((f) => f.status !== "error").length) : list.length;
    Array.from(list).slice(0, room).forEach(upload);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function remove(f: UploadedFile) {
    if (f.documentId && f.status === "ready") {
      const res = await removeDocument(f.documentId);
      if (!res.ok) return patch(f.key, { error: res.error });
    }
    onChange((list) => list.filter((x) => x.key !== f.key));
  }

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-charcoal">
          {label}
          {!required && <span className="ms-1.5 text-xs font-normal text-muted">(اختياري)</span>}
        </label>
      </div>

      {!disabled && (
        <label
          htmlFor={id}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            pick(e.dataTransfer.files);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 border border-dashed px-4 py-5 text-center transition-colors ${
            error ? "border-danger bg-danger-soft" : dragging ? "border-secondary bg-accent-soft" : "border-line bg-white hover:border-secondary/50 hover:bg-surface"
          }`}
        >
          <Paperclip aria-hidden className="size-5 text-muted" />
          <span className="text-sm font-medium text-charcoal">اختر ملفاً أو اسحبه هنا</span>
          <span className="text-xs text-muted">{acceptLabel(accept)}</span>
          <input
            ref={inputRef}
            id={id}
            type="file"
            multiple
            accept={acceptAttr(accept)}
            className="sr-only"
            onChange={(e) => pick(e.target.files)}
            aria-describedby={error ? `${id}-msg` : undefined}
          />
        </label>
      )}

      {visible.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {visible.map((f) => (
            <li
              key={f.key}
              className={`flex items-center gap-3 border px-3 py-2 text-sm ${f.status === "error" ? "border-danger/30 bg-danger-soft" : "border-line bg-white"}`}
            >
              {f.status === "uploading" ? (
                <Loader2 aria-hidden className="size-4 shrink-0 animate-spin text-gold-ink" />
              ) : f.status === "ready" ? (
                <CheckCircle2 aria-hidden className="size-4 shrink-0 text-gold-ink" />
              ) : (
                <AlertCircle aria-hidden className="size-4 shrink-0 text-danger" />
              )}
              <FileText aria-hidden className="hidden size-4 shrink-0 text-muted sm:block" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-charcoal" dir="auto">
                  {f.name}
                </span>
                <span className={`block text-xs ${f.status === "error" ? "text-danger" : "text-muted"}`}>
                  {f.status === "uploading" ? `جارٍ الرفع ${f.progress ?? 0}%` : f.status === "error" ? f.error : formatSize(f.size)}
                </span>
                {f.status === "uploading" && (
                  <span className="mt-1 block h-0.5 bg-primary/10">
                    <span className="block h-full bg-ies-gold transition-all" style={{ width: `${f.progress ?? 0}%` }} />
                  </span>
                )}
              </span>
              {!disabled && f.status !== "uploading" && (
                <button type="button" onClick={() => remove(f)} className="p-1 text-muted hover:text-danger" aria-label={`حذف ${f.name}`}>
                  <X aria-hidden className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {hint && !error && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
      {error && (
        <p id={`${id}-msg`} className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
