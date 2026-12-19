"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Loader2 } from "lucide-react";
import { btn } from "@/components/ui/controls";
import { directUpload } from "@/components/uploads/directUpload";
import { finishPlanUpload, startPlanUpload } from "@/lib/actions/uploads";

/** رفع المخطط عبر مسار الرفع المباشر الموجود (نفس الحدود اليومية لأداة الحصر الحالية) */
/** target: وجهة ما بعد الرفع — صفحة المخطط في حصر الكميات (الافتراضي) أو العارض ثلاثي الأبعاد */
export default function PlanUpload({ maxMb, perDay, target = "quantities" }: { maxMb: number; perDay: number; target?: "quantities" | "3d" }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    setBusy(true);
    setProgress(0);
    try {
      const r = await directUpload(file, () => startPlanUpload({ name: file.name, size: file.size }), finishPlanUpload, setProgress);
      router.push(target === "3d" ? `/plan-3d/${r.id}` : `/quantities/plan/${r.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر رفع المخطط. حاول مجدداً.");
      setBusy(false);
    }
  }

  return (
    <section className="ies-card space-y-4 p-5" aria-labelledby="upload-title">
      <h2 id="upload-title" className="text-base font-semibold text-heading">
        رفع المخطط
      </h2>
      <ul className="list-disc space-y-1 ps-5 text-sm text-muted">
        <li>أفضل النتائج: ملف DWG أو DXF، أو PDF مصدَّر مباشرة من برنامج الرسم.</li>
        <li>الـ PDF الممسوح ضوئياً يُعرض ويُعايَر يدوياً، لكن لا تُقرأ منه الأبعاد آلياً.</li>
        <li>
          الحد الأقصى {maxMb} ميغابايت للملف، و{perDay} ملفاً في اليوم.
        </li>
      </ul>
      {/* تسمية ظاهرة مربوطة بحقل الملف؛ الزر أدناه يفتح الحقل نفسه، فيُستبعد الحقل من ترتيب Tab لتجنّب التكرار */}
      <label htmlFor="plan-file" className="block text-sm font-semibold text-heading">
        ملف المخطط (PDF أو DWG أو DXF أو صورة)
      </label>
      <input
        ref={input}
        id="plan-file"
        type="file"
        tabIndex={-1}
        accept=".pdf,.dwg,.dxf,.jpg,.jpeg,.png,.webp"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
          e.target.value = "";
        }}
      />
      <button type="button" className={btn.primary} disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <FileUp aria-hidden className="size-4" />}
        {busy ? `جارٍ الرفع ${progress}%` : "اختر ملف المخطط"}
      </button>
      {error && (
        <p role="alert" className="rounded-sm bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
