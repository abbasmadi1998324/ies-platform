export const severityLabels: Record<string, string> = {
  critical: "حرجة",
  high: "عالية",
  medium: "متوسطة",
  low: "منخفضة",
};

export const severityTone: Record<string, string> = {
  critical: "bg-danger text-white",
  high: "bg-danger/10 text-danger",
  medium: "bg-gold/20 text-charcoal",
  low: "bg-charcoal/5 text-muted",
};

export const resolutionLabels: Record<string, string> = {
  open: "مفتوحة",
  in_progress: "قيد المعالجة",
  resolved: "تمت المعالجة",
  rejected: "مرفوضة",
};

export const deliverableStatusLabel = (status: string, qaAt: Date | null) =>
  ({
    draft: qaAt ? "معتمد من الجودة — بانتظار التسليم" : "قيد الإعداد",
    qa_pending: "بانتظار مراجعة الجودة",
    returned: "أُرجع للمهندس",
    released: "مسلّم للعميل",
    accepted: "اعتمده العميل",
    revision_requested: "طُلب تعديله",
  })[status] ?? status;
