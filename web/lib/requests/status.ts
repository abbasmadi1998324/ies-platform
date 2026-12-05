import type { RequestStatus, UserRole } from "@/lib/db/schema";

export const statusLabels: Record<RequestStatus, string> = {
  draft: "مسودة",
  submitted: "تم الإرسال",
  pending_screening: "بانتظار التدقيق",
  info_required: "بيانات ناقصة",
  pending_quote: "بانتظار عرض السعر",
  pending_client_approval: "بانتظار موافقة العميل",
  assigning: "قيد التعيين",
  in_progress: "قيد التنفيذ",
  pending_qa: "بانتظار الجودة",
  ready_for_delivery: "جاهز للتسليم",
  delivered: "تم التسليم",
  revision_requested: "طلب تعديل",
  completed: "مكتمل",
  cancelled: "ملغي",
};

/** نبرة اللون في الشارة */
export const statusTone: Record<RequestStatus, "neutral" | "action" | "progress" | "done" | "danger"> = {
  draft: "neutral",
  submitted: "progress",
  pending_screening: "progress",
  info_required: "action",
  pending_quote: "progress",
  pending_client_approval: "action",
  assigning: "progress",
  in_progress: "progress",
  pending_qa: "progress",
  ready_for_delivery: "progress",
  delivered: "action",
  revision_requested: "progress",
  completed: "done",
  cancelled: "danger",
};

/** الانتقالات المسموحة ومن يملك تنفيذها */
export const transitions: Partial<Record<RequestStatus, Partial<Record<RequestStatus, UserRole[]>>>> = {
  draft: { submitted: ["client"], cancelled: ["client", "admin"] },
  submitted: { pending_screening: ["client", "admin"], cancelled: ["client", "admin"] },
  pending_screening: { info_required: ["admin"], pending_quote: ["admin"], cancelled: ["client", "admin"] },
  info_required: { pending_screening: ["client", "admin"], cancelled: ["client", "admin"] },
  pending_quote: { pending_client_approval: ["admin"], info_required: ["admin"], cancelled: ["client", "admin"] },
  pending_client_approval: { assigning: ["client"], pending_quote: ["client", "admin"], cancelled: ["client", "admin"] },
  assigning: { in_progress: ["admin"], cancelled: ["admin"] },
  in_progress: { pending_qa: ["engineer", "admin"], cancelled: ["admin"] },
  pending_qa: { in_progress: ["admin"], ready_for_delivery: ["admin"], cancelled: ["admin"] },
  ready_for_delivery: { delivered: ["admin"], in_progress: ["admin"], cancelled: ["admin"] },
  delivered: { completed: ["client", "admin"], revision_requested: ["client"] },
  revision_requested: { in_progress: ["admin", "engineer"], cancelled: ["admin"] },
};

export function canTransition(from: RequestStatus, to: RequestStatus, role: UserRole) {
  return transitions[from]?.[to]?.includes(role) ?? false;
}

/** الحالات التي يمكن للعميل فيها تعديل بيانات الطلب ومرفقاته */
export const clientEditable: RequestStatus[] = ["draft", "info_required"];

export const finalStatuses: RequestStatus[] = ["completed", "cancelled"];

/** ما ينتظر من كل طرف (لعرض "مطلوب منك") */
export function awaitingRole(status: RequestStatus): UserRole | null {
  switch (status) {
    case "info_required":
    case "pending_client_approval":
    case "delivered":
    case "draft":
      return "client";
    case "in_progress":
    case "revision_requested":
      return "engineer";
    case "pending_screening":
    case "pending_quote":
    case "assigning":
    case "pending_qa":
    case "ready_for_delivery":
    case "submitted":
      return "admin";
    default:
      return null;
  }
}
