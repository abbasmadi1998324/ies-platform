import type { ReactNode } from "react";
import DashArea from "@/components/dashboard/DashArea";

/** غلاف لوحة التحكم — تنسيق فقط */
export default function Layout({ children }: { children: ReactNode }) {
  return <DashArea>{children}</DashArea>;
}
