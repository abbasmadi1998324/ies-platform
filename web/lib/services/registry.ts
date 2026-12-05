import type { FormDefinition } from "./form-types";
import type { ServiceSlug } from "@/lib/data/services";
import { quantitiesForm } from "./definitions/quantities";
import { designReviewForm } from "./definitions/design-review";
import { tendersForm } from "./definitions/tenders";
import { designRequestForm } from "./definitions/design-request";

/** سجل الخدمات: لإضافة خدمة جديدة يكفي تعريف نموذجها وإضافتها هنا وفي lib/data/services.ts */
export const serviceForms: Record<ServiceSlug, { form: FormDefinition; prefix: string }> = {
  quantities: { form: quantitiesForm, prefix: "QT" },
  "design-review": { form: designReviewForm, prefix: "DR" },
  tenders: { form: tendersForm, prefix: "TN" },
  "design-request": { form: designRequestForm, prefix: "DS" },
};

export function isServiceSlug(value: string): value is ServiceSlug {
  return value in serviceForms;
}

export function formFor(slug: string): FormDefinition | null {
  return isServiceSlug(slug) ? serviceForms[slug].form : null;
}
