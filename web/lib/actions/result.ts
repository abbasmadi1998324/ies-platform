import "server-only";
import { unstable_rethrow } from "next/navigation";
import { ActionError } from "@/lib/requests/core";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

/** يغلّف منطق الإجراء: يحوّل أخطاء العمل إلى رسالة عربية ولا يكشف تفاصيل الأخطاء الداخلية */
export async function run<T extends object>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ActionError) return { ok: false, error: error.message };
    console.error("[action]", error);
    return { ok: false, error: "حدث خطأ غير متوقع. حاول مجدداً." };
  }
}
