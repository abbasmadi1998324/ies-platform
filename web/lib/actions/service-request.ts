"use server";

import { getService } from "@/lib/data/services";
import { contactFields, serviceFormFields } from "@/lib/data/request-fields";
import { validateFields } from "@/lib/forms/validate";
import type { RequestState } from "@/lib/forms/types";

export async function submitServiceRequest(
  slug: string,
  _prev: RequestState,
  formData: FormData,
): Promise<RequestState> {
  const service = getService(slug);
  if (!service) {
    return { status: "error", message: "الخدمة المطلوبة غير موجودة.", errors: {}, values: {} };
  }

  const { values, errors } = validateFields([...serviceFormFields[service.slug], ...contactFields], formData);

  if (Object.keys(errors).length > 0) {
    return {
      status: "error",
      message: "يرجى مراجعة الحقول المشار إليها وتصحيحها.",
      errors,
      values,
    };
  }

  // TODO (المرحلة 2): حفظ الطلب في قاعدة البيانات وإشعار فريق المنصة.
  // حالياً يتم التحقق من البيانات فقط ولا يُحفظ الطلب.

  return { status: "success", serviceTitle: service.title };
}
