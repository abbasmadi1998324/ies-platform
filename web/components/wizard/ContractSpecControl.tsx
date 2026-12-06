"use client";

import { useMemo } from "react";
import type { FormErrors } from "@/lib/services/form-types";
import { normalizeSpec, type SpecData } from "@/lib/contracts/spec";
import { StepItems, StepScope, StepType, TenderMode } from "@/components/contracts/SpecBuilder";

/**
 * مواصفات العمل في طلب التندر — نفس مكتبة فقرات العقد:
 * نوع العقد ← أسئلة «هل توجد…؟» ← فقرات العمل، يجيب عنها صاحب العمل وحده.
 */
export default function ContractSpecControl({
  fieldKey,
  value,
  onChange,
  errors,
}: {
  fieldKey: string;
  value: unknown;
  onChange: (v: unknown) => void;
  errors: FormErrors;
}) {
  const data = useMemo(() => normalizeSpec(value), [value]);
  const update = (fn: (d: SpecData) => void) =>
    onChange((prev: unknown) => {
      const next = normalizeSpec(structuredClone(prev ?? {}));
      fn(next);
      return { schema: 2, type: next.type, groups: next.groups, items: next.items, customGroups: next.customGroups, customItems: next.customItems };
    });
  const prefix = `${fieldKey}.`;
  const show = (p: string) => !!errors[prefix + p];
  const showMissing = Object.keys(errors).some((k) => k === fieldKey || k.startsWith(prefix));

  return (
    <TenderMode.Provider value={true}>
      <div className="space-y-10">
        <StepType data={data} update={update} />
        {data.type && (
          <>
            <div className="border-t border-charcoal/10 pt-8">
              <StepScope data={data} update={update} show={show} />
            </div>
            <div className="border-t border-charcoal/10 pt-8">
              <StepItems data={data} update={update} show={show} showMissing={showMissing} />
            </div>
          </>
        )}
      </div>
    </TenderMode.Provider>
  );
}
