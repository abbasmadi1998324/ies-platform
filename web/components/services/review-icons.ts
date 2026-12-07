import type { LucideIcon } from "lucide-react";
import { Building2, Droplets, Landmark, LayoutGrid, Sofa, Zap } from "lucide-react";
import type { ReviewTypeIcon } from "@/lib/services/review-types";

/** أيقونات أنواع مراجعة التصاميم */
export const reviewIcons: Record<ReviewTypeIcon, LucideIcon> = {
  plans: LayoutGrid,
  facade: Building2,
  structure: Landmark,
  electric: Zap,
  plumbing: Droplets,
  interior: Sofa,
};

export const reviewIcon = (name?: string): LucideIcon | undefined => (name && name in reviewIcons ? reviewIcons[name as ReviewTypeIcon] : undefined);
