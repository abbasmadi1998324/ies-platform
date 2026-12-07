import { bpToPercent, getCommissionRateBp } from "@/lib/market/settings";
import { fmtIqd } from "@/lib/format";

/** شرح العمولة بالأرقام — تُقرأ النسبة من إعدادات المنصة */
export default async function CommissionNote() {
  const bp = await getCommissionRateBp();
  const amount = 1_000_000;
  const fee = Math.round((amount * bp) / 10_000);
  return (
    <span>
      تأخذ المنصة عمولة {bpToPercent(bp)} من قيمة الخدمة المنفذة فعلاً، تُخصم مرة واحدة من مستحقات مقدم الخدمة. مثال: خدمة بقيمة {fmtIqd(amount)} ← عمولة {fmtIqd(fee)} ← صافي مقدم الخدمة {fmtIqd(amount - fee)}. لا عمولة على مبلغ لم يُحصَّل، ولا على اتفاق لم يُنفذ.
    </span>
  );
}
