import type { RequestStatus } from "@/lib/db/schema";

/**
 * مراحل طلب التصميم الهندسي كما يراها الزبون وفريق المنصة.
 * تُشتق من حالة الطلب الداخلية (المشتركة بين الخدمات) دون تغيير آلية العمل:
 * «طلب جديد» و«قيد المراجعة» كلاهما حالة pending_screening، ويفرّق بينهما حدث «review_started».
 */
export const designStages = [
  { key: "new", label: "طلب جديد" },
  { key: "review", label: "قيد المراجعة" },
  { key: "info", label: "بانتظار معلومات من الزبون" },
  { key: "pricing", label: "قيد التسعير أو تأكيد الخدمة" },
  { key: "work", label: "قيد التنفيذ" },
  { key: "client_review", label: "بانتظار مراجعة الزبون" },
  { key: "revision", label: "يحتاج تعديلات" },
  { key: "done", label: "مكتمل وتم التسليم" },
] as const;

export type DesignStage = (typeof designStages)[number]["key"];

export const REVIEW_STARTED = "review_started";

export function designStageOf(status: RequestStatus, reviewStarted: boolean): DesignStage | null {
  switch (status) {
    case "submitted":
    case "pending_screening":
      return reviewStarted ? "review" : "new";
    case "info_required":
      return "info";
    case "pending_quote":
    case "pending_client_approval":
      return "pricing";
    case "assigning":
    case "in_progress":
    case "pending_qa":
    case "ready_for_delivery":
      return "work";
    case "delivered":
      return "client_review";
    case "revision_requested":
      return "revision";
    case "completed":
      return "done";
    default:
      return null; // مسودة أو ملغى
  }
}

export const designStageLabel = (s: DesignStage) => designStages.find((x) => x.key === s)!.label;
