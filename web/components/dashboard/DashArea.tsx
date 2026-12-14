import type { ReactNode } from "react";

/**
 * غلاف لوحات التحكم (العميل، مقدم الخدمة، الإدارة، الحساب، المسار السابق).
 * يميّز هذه الصفحات بصرياً عن الموقع العام عبر متغيّر CSS «dash»:
 * شريط علوي مختصر، ترويسة صفحة مضغوطة، خلفية عمل، وتذييل مختصر.
 * تنسيق فقط — لا يغيّر أي بيانات أو صلاحيات أو مسارات.
 */
export default function DashArea({ children }: { children: ReactNode }) {
  return (
    <div data-dash className="min-h-full">
      {children}
    </div>
  );
}
