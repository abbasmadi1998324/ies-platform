import { getCurrentUser } from "@/lib/auth/session";
import { pricesPageAccess } from "@/lib/tools/server";
import { PathHeaderLink } from "@/components/Navbar";

/** رابط «أسعار المواد» في الشريط العلوي: يظهر فقط حين تكون الصفحة متاحة للمستخدم (عامة، أو للمدير) */
export default async function PricesNavLink() {
  const user = await getCurrentUser();
  const { visible } = await pricesPageAccess(user ? { id: user.id, role: user.role } : null);
  return visible ? <PathHeaderLink href="/tools/prices" label="أسعار المواد" /> : null;
}
