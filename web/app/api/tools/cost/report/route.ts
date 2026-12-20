import { estimateCost, fmtBig, normalizeInput, type CostInput } from "@/lib/cost/engine";
import { COST_AR, scopeLabel } from "@/lib/cost/labels";
import { loadCostRates } from "@/lib/cost/server";
import { GOVERNORATE_AR } from "@/lib/tools/shared/labels";
import { pdfResponse, renderToolDocument, type DocSection } from "@/lib/tools/shared/export";
import { overLimit } from "@/lib/rate-limit";
import { getMember } from "@/lib/auth/member";

/**
 * تقرير PDF لحاسبة الكلفة — للأعضاء المسجّلين فقط. يعيد الحساب على الخادم بالأسعار الفعّالة (لا يثق بأرقام المتصفح)،
 * ومحدود بعدد تقارير لكل IP في الساعة لأن توليد PDF مكلف.
 */
export async function POST(request: Request) {
  if (!(await getMember())) return Response.json({ error: "سجّل الدخول أو أنشئ حساباً مجانياً لتنزيل التقرير." }, { status: 401 });
  let body: { input?: Partial<Record<keyof CostInput, unknown>> };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "طلب غير صالح." }, { status: 400 });
  }
  if (await overLimit("cost_pdf", 30, 3600_000)) return Response.json({ error: "عدد كبير من التقارير من هذا الجهاز. حاول بعد قليل." }, { status: 429 });

  const rates = await loadCostRates();
  const r = estimateCost(normalizeInput(body.input), rates);
  const i = r.input;
  const n = (x: number) => Math.round(x).toLocaleString("en-US");

  const sections: DocSection[] = [
    {
      title: "الخلاصة",
      note: "تقدير أولي للتخطيط والميزانية، وليس عرض سعر. الأسعار الفعلية تختلف حسب المقاول والمواد ووقت التنفيذ.",
      table: {
        head: ["البند", "القيمة"],
        rows: [
          ["الكلفة التقديرية (الرقم الأوسط)", `${n(r.total)} د.ع`],
          ["المدى المتوقع", `${n(r.low)} — ${n(r.high)} د.ع`],
          ["كلفة المتر المربع", `${n(r.perM2)} د.ع`],
          ["مدة التنفيذ التقديرية", `${r.months[0]} — ${r.months[1]} شهر`],
        ],
      },
    },
    {
      title: "الذرعة (مساحة البناء المحسوبة)",
      table: {
        head: ["البند", "المساحة (م²)"],
        rows: [
          [`الطوابق (${i.floors} × ${n(i.groundArea)} م²)`, r.ziraa.floors],
          ["ملحقات (ستارة، بيتونة، سياج)", r.ziraa.annex],
          ["غرفة السطح", r.ziraa.roof],
          ["البلكونات (بنصف المساحة)", r.ziraa.balconies],
          ["السرداب", r.ziraa.basement],
          ["المجموع", r.ziraa.total + r.ziraa.basement],
        ].filter((row) => row[1] !== 0) as (string | number)[][],
        numeric: [1],
      },
    },
    {
      title: "تفاصيل الحساب",
      table: {
        head: ["البند", "الكمية", "السعر", "المبلغ (د.ع)", "طريقة الحساب"],
        rows: [
          ...r.lines.map((l) => [l.label, `${Math.round(l.qty * 100) / 100} ${l.unit}`, n(l.rate), n(l.amount), l.formula]),
          ...(r.supervision ? [["الإشراف الهندسي", "", `${rates.supervisionPct}%`, n(r.supervision), "نسبة من كلفة البناء"]] : []),
          ...(r.contingency ? [["احتياط للطوارئ وفروقات الأسعار", "", `${rates.contingencyPct}%`, n(r.contingency), "نسبة من المجموع"]] : []),
          ["المجموع (مقرّباً)", "", "", n(r.total), ""],
        ],
        numeric: [2, 3],
      },
    },
    ...r.stages.map((s) => ({
      title: `توزيع ${s.label}`,
      table: { head: ["البند", "المبلغ التقريبي (د.ع)"], rows: s.items.map((x) => [x.label, n(x.amount)]), numeric: [1] },
    })),
    {
      title: "ملاحظات وافتراضات",
      html: `<ul>${[...r.notes, ...COST_AR.excluded.map((x) => `لا يشمل: ${x}`)].map((x) => `<li>${x.replace(/</g, "&lt;")}</li>`).join("")}</ul><p class="muted">طريقة الحساب: كميات المواد لكل م² من الذرعة × أسعار السوق، مع أجور القالب والبناء، وتسليم المفتاح بسعر المتر حسب المستوى. الأسعار محدّثة بتاريخ ${rates.updatedOn}.</p>`,
    },
  ];

  const html = await renderToolDocument({
    title: "تقدير كلفة البناء",
    subtitle: `${GOVERNORATE_AR[i.gov]} · ${scopeLabel(i.scope)}${i.scope !== "structure" ? ` · مستوى ${COST_AR.level[i.level].title}` : ""} · ${fmtBig(r.total)} دينار`,
    badge: "تقديري",
    meta: [
      ["المحافظة", GOVERNORATE_AR[i.gov]],
      ["نوع العمل", scopeLabel(i.scope)],
      ["عدد الطوابق", String(i.floors)],
      ["مساحة الطابق الأرضي", `${n(i.groundArea)} م²`],
    ],
    sections,
    footerNote: "تقدير آلي من حاسبة كلفة البناء — راجع مهندساً قبل التعاقد",
  });
  return pdfResponse(html, "ies-building-cost-estimate.pdf", "تقدير كلفة البناء");
}
