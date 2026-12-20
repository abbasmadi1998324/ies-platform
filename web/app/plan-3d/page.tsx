import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "@/components/ui/Loading";
import MemberGate from "@/components/auth/MemberGate";
import { Box, Eye, ImageDown, Layers } from "lucide-react";
import PageHeader from "@/components/ui/PageHeader";
import PlanUpload from "@/components/quantities/PlanUpload";
import { MAX_PLANS_PER_DAY, PLAN_MAX_MB } from "@/lib/takeoff/plans";

export const metadata: Metadata = {
  title: "حوّل مخططك إلى 3D",
  description: "ارفع المسقط الأفقي لبيتك (PDF أو DWG أو DXF) وشاهده نموذجاً ثلاثي الأبعاد مجاناً: تدوير، منظر علوي، مقطع، وتنزيل صورة أو نموذج GLB.",
  alternates: { canonical: "/plan-3d" },
};

const FEATURES = [
  { icon: Box, title: "نموذج ثلاثي الأبعاد", text: "جدران وأبواب وشبابيك وأرضيات ملوّنة بحسب الفضاء." },
  { icon: Eye, title: "زوايا متعددة", text: "منظور، منظر من الأعلى، ومقطع أفقي لرؤية الداخل." },
  { icon: Layers, title: "ارتفاع قابل للتعديل", text: "غيّر ارتفاع الطابق وأظهر السقف أو أخفه." },
  { icon: ImageDown, title: "تنزيل مجاني", text: "صورة PNG ونموذج GLB يُفتح في Blender وSketchUp." },
];

/** صفحة الأداة مفتوحة، والرفع للأعضاء المسجّلين: (نفس مسار رفع مخططات الحصر وحدوده اليومية) ثم العرض في /plan-3d/[planId] */
export default function Plan3DPage() {
  return (
    <>
      <PageHeader
        title="حوّل مخططك إلى 3D"
        description="ارفع المسقط الأفقي وشاهده مجسّماً خلال ثوانٍ — مجاناً للأعضاء."
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "الأدوات الهندسية", href: "/tools" }, { label: "المخطط ثلاثي الأبعاد" }]}
      />
      <div className="mx-auto max-w-5xl space-y-8 px-5 py-8 sm:px-6">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <li key={f.title} className="ies-card p-4">
              <f.icon aria-hidden className="size-5 text-gold-ink" />
              <h2 className="mt-2 text-sm font-semibold text-heading">{f.title}</h2>
              <p className="mt-1 text-xs leading-6 text-muted">{f.text}</p>
            </li>
          ))}
        </ul>
        <Suspense fallback={<Loading />}>
          <MemberGate next="/plan-3d" tool="المخطط ثلاثي الأبعاد">
        <div className="mx-auto max-w-3xl">
          <PlanUpload maxMb={PLAN_MAX_MB} perDay={MAX_PLANS_PER_DAY} target="3d" />
          <p className="mt-3 text-xs leading-6 text-muted">
            النموذج كتلي تقريبي يُبنى آلياً من المسقط الأفقي لطابق واحد، ولا يغني عن التصميم المعماري. ملفك يبقى خاصاً بك ولا يظهر لغيرك.
          </p>
        </div>
          </MemberGate>
        </Suspense>
      </div>
    </>
  );
}
