import { Download, FileText } from "lucide-react";
import type { Field, FormData, FormDefinition } from "@/lib/services/form-types";
import { optionLabel, visibleFields, visibleSteps } from "@/lib/services/engine";
import { tenderTemplateFields, tenderTemplates, workGroups } from "@/lib/services/tender-templates";
import { specTypeInfo } from "@/lib/contracts/library";
import { activeGroups, execLabels, normalizeSpec, supplyLabels } from "@/lib/contracts/spec";

export type SummaryFile = { versionId?: string; name: string; size: number };

const sizeLabel = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} م.ب` : `${Math.max(1, Math.round(b / 1024))} ك.ب`);

/** عرض إجابات النموذج مجمّعة حسب المراحل — يعمل في الخادم والمتصفح */
export default function FormSummary({
  form,
  data,
  files,
  onEditStep,
  downloadable,
  showLegacy,
}: {
  form: FormDefinition;
  data: FormData;
  files: Record<string, SummaryFile[]>;
  onEditStep?: (stepKey: string) => void;
  downloadable?: boolean;
  /** إظهار بيانات النموذج السابق (لفريق المنصة فقط) */
  showLegacy?: boolean;
}) {
  const steps = visibleSteps(form, data).filter((s) => s.key !== "review" && (showLegacy || !s.legacy));

  return (
    <div className="space-y-6">
      {steps.map((step) => {
        const fields = visibleFields(step, data).filter((f) => f.type !== "consent" && f.type !== "takeoff-coverage");
        if (!fields.length) return null;
        return (
          <section key={step.key} className="border border-line">
            <header className="flex items-center justify-between border-b border-line bg-sand/60 px-5 py-3">
              <h3 className="text-sm font-semibold text-charcoal">{step.title}</h3>
              {onEditStep && (
                <button type="button" onClick={() => onEditStep(step.key)} className="text-xs font-semibold text-charcoal underline decoration-gold underline-offset-4">
                  تعديل
                </button>
              )}
            </header>
            <dl className="grid gap-x-8 gap-y-4 p-5 sm:grid-cols-2">
              {fields.map((field) => (
                <SummaryItem key={field.key} field={field} data={data} files={files[field.key] ?? []} downloadable={downloadable} />
              ))}
            </dl>
          </section>
        );
      })}
    </div>
  );
}

function SummaryItem({ field, data, files, downloadable }: { field: Field; data: FormData; files: SummaryFile[]; downloadable?: boolean }) {
  const value = data[field.key];
  const wide = field.type === "textarea" || field.type === "repeat" || field.type === "tender-items" || field.type === "contract-spec" || field.type === "multiselect" || field.width === "full";

  let content: React.ReactNode;
  if (field.type === "attachment") {
    content = files.length ? (
      <ul className="space-y-1">
        {files.map((f, i) => (
          <li key={i} className="flex items-center gap-2 text-sm">
            <FileText aria-hidden className="size-3.5 shrink-0 text-muted" />
            {downloadable && f.versionId ? (
              <a href={`/api/files/${f.versionId}`} className="truncate text-charcoal underline decoration-gold underline-offset-4" dir="auto">
                {f.name}
              </a>
            ) : (
              <span className="truncate" dir="auto">
                {f.name}
              </span>
            )}
            <span className="shrink-0 text-xs text-muted">{sizeLabel(f.size)}</span>
            {downloadable && f.versionId && <Download aria-hidden className="size-3.5 shrink-0 text-muted" />}
          </li>
        ))}
      </ul>
    ) : (
      "—"
    );
  } else if (field.type === "repeat") {
    const rows = Array.isArray(value) ? (value as FormData[]) : [];
    content = rows.length ? (
      <div tabIndex={0} role="region" aria-label="جدول البيانات المدخلة" className="overflow-x-auto">
        <table className="w-full min-w-96 text-sm">
          <thead>
            <tr className="border-b border-line text-xs text-muted">
              {field.fields.map((f) => (
                <th key={f.key} className="px-2 py-1.5 text-start font-medium">
                  {f.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-line">
                {field.fields.map((f) => (
                  <td key={f.key} className="px-2 py-1.5">
                    {optionLabel(f, r[f.key])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      "—"
    );
  } else if (field.type === "tender-items") {
    const items = Array.isArray(value) ? (value as FormData[]) : [];
    content = items.length ? (
      <ol className="space-y-3">
        {items.map((it, i) => {
          const template = tenderTemplates.find((t) => t.key === it.template);
          const attrs = (it.attributes ?? {}) as FormData;
          return (
            <li key={i} className="border border-line p-3 text-sm rounded-lg">
              <div className="font-semibold text-charcoal">
                {i + 1}. {String(it.name ?? "")}
              </div>
              <div className="mt-1 text-xs text-muted">
                {workGroups.find((g) => g.value === it.workGroup)?.label}
                {template && template.key !== "generic" ? ` · ${template.label}` : ""}
              </div>
              <dl className="mt-2 grid gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                {[...tenderTemplateFields.base.map((f) => [f, it[f.key]] as const), ...(template?.fields ?? []).map((f) => [f, attrs[f.key]] as const)]
                  .filter(([, v]) => v !== undefined && v !== "" && v !== null)
                  .map(([f, v]) => (
                    <div key={f.key} className="flex gap-1.5">
                      <dt className="text-muted">{f.label}:</dt>
                      <dd className="text-charcoal">{optionLabel(f, v)}</dd>
                    </div>
                  ))}
              </dl>
            </li>
          );
        })}
      </ol>
    ) : (
      "—"
    );
  } else if (field.type === "contract-spec") {
    content = value ? <SpecSummary value={value} /> : "—";
  } else {
    content = <span className="whitespace-pre-line">{optionLabel(field, value)}</span>;
  }

  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <dt className="text-xs text-muted">{field.label}</dt>
      <dd className="mt-1 text-sm text-charcoal">{content}</dd>
    </div>
  );
}

/** ملخص مواصفات العمل (نظام فقرات العقد): المجموعات المشمولة وإجابات صاحب العمل */
function SpecSummary({ value }: { value: unknown }) {
  const d = normalizeSpec(value);
  const groups = activeGroups(d);
  return (
    <div className="space-y-3">
      <p className="font-semibold">{specTypeInfo(d.type)?.label ?? "—"}</p>
      {groups.map((g, gi) => {
        const answered = g.items.filter((i) => i.status !== "unanswered" && i.status !== "na" && i.status !== "excluded");
        const off = g.items.filter((i) => i.status === "na" || i.status === "excluded");
        const gs = d.groups[g.key];
        return (
          <div key={g.key} className="border border-line p-3 rounded-lg">
            <p className="text-sm font-semibold text-charcoal">
              {gi + 1}. {g.label}
            </p>
            {gs?.supply && (
              <p className="mt-0.5 text-xs text-muted">
                توفير المواد: {supplyLabels[gs.supply]} · التنفيذ: {gs.exec === "other" ? gs.execOther : gs.exec ? execLabels[gs.exec] : "—"}
              </p>
            )}
            {answered.length ? (
              <dl className="mt-2 space-y-1.5 text-xs">
                {answered.map((i) => (
                  <div key={i.id}>
                    <dt className="inline font-medium text-charcoal">{i.title}: </dt>
                    <dd className="inline whitespace-pre-line text-charcoal">{i.state.first?.trim() || "—"}</dd>
                    {i.state.review && <span className="ms-2 text-danger">(تحتاج مراجعة فنية)</span>}
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-1 text-xs text-muted">لا توجد إجابات.</p>
            )}
            {off.length > 0 && <p className="mt-2 text-xs text-muted">غير منطبقة أو غير مشمولة: {off.map((i) => i.title).join("، ")}</p>}
          </div>
        );
      })}
    </div>
  );
}
