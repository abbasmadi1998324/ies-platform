import { brand } from "@/lib/brand";
import ExcelJS from "exceljs";
import { getCurrentUser } from "@/lib/auth/session";
import { getEstimate } from "@/lib/takeoff/server";
import { labelOf, options, spaceArea, totalArea } from "@/lib/takeoff/input";
import { rateCategoryTitles } from "@/lib/takeoff/rates";
import { basisLabels, groupTitles } from "@/lib/takeoff/types";
import { audit } from "@/lib/audit";

const GOLD = "FFC6A45C";
const SAND = "FFF3EEE3";
const BLUE = "FFEEF4FA";
const PURPLE = "FFF3F0FA";

/** تقرير الحصر التقديري بصيغة Excel (أوراق من اليمين لليسار) — لصاحبه وللإدارة */
export async function GET(_request: Request, ctx: RouteContext<"/api/takeoff/[id]/xlsx">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("يجب تسجيل الدخول", { status: 401 });
  const e = await getEstimate(user, id);
  if (!e) return new Response("غير موجود", { status: 404 });
  const { input: d, result: r } = e;

  const wb = new ExcelJS.Workbook();
  wb.creator = brand.fullName;
  wb.created = new Date();

  const v2 = d.spaces.length > 0;
  const header = (ws: ExcelJS.Worksheet, row: number, labels: string[], fill = GOLD) => {
    labels.forEach((l, i) => {
      const c = ws.getRow(row).getCell(i + 1);
      c.value = l;
      c.font = { bold: true, color: { argb: "FF222222" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
      c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    });
  };
  const title = (ws: ExcelJS.Worksheet, text: string, cols: number) => {
    ws.mergeCells(1, 1, 1, cols);
    ws.getCell(1, 1).value = text;
    ws.getCell(1, 1).font = { bold: true, size: 14 };
    ws.mergeCells(2, 1, 2, cols);
    ws.getCell(2, 1).value = `${e.number} — ${e.title}. النتائج المعتمدة على معدلات هندسية تقديرية وليست نهائية.`;
    ws.getCell(2, 1).font = { italic: true, size: 10, color: { argb: "FF6B6B6B" } };
  };

  /* 1) الملخص */
  const s = wb.addWorksheet("الملخص", { views: [{ rightToLeft: true }] });
  s.columns = [{ width: 34 }, { width: 22 }, { width: 12 }, { width: 26 }];
  title(s, v2 ? "تقرير حصر كميات بمخططات محدودة" : "تقرير حصر كميات تقديري", 4);
  let row = 4;
  const kv = (k: string, v: string | number) => {
    s.getRow(row).getCell(1).value = k;
    s.getRow(row).getCell(1).font = { bold: true };
    s.getRow(row).getCell(2).value = v;
    row++;
  };
  kv("اسم المشروع", d.project.name);
  kv("صاحب المشروع", d.project.owner);
  kv("الهاتف", d.project.phone);
  kv("الموقع", [d.project.governorate, d.project.location].filter(Boolean).join(" — "));
  kv("نوع المشروع", "بيت سكني");
  if (d.project.landArea) kv("مساحة الأرض (م²)", d.project.landArea);
  if (d.project.frontage && d.project.depth) kv("واجهة × عمق الأرض (م)", `${d.project.frontage} × ${d.project.depth}`);
  if (!v2) kv("الحمامات / المطابخ", `${d.rooms.bathrooms ?? "—"} / ${d.rooms.kitchens ?? "—"}`);
  kv("المخطط المعماري", d.plan?.name ?? "—");
  row++;
  header(s, row++, ["الطابق", "مساحة البناء (م²)", "الارتفاع (م)"]);
  for (const f of d.floors) {
    s.getRow(row).values = [f.name, f.area ?? "", f.height ?? ""];
    row++;
  }
  s.getRow(row).values = ["الإجمالي", totalArea(d)];
  s.getRow(row).font = { bold: true };
  row += 2;
  header(s, row++, ["المادة", "الكمية مع الهدر", "الوحدة", "المصدر"]);
  for (const m of r.materials) {
    s.getRow(row).values = [m.name, m.qty, m.unit, basisLabels[m.basis]];
    row++;
  }
  row++;
  header(s, row++, ["قيمة مشتقة", "الكمية", "الوحدة", "المصدر"]);
  for (const x of r.derived) {
    s.getRow(row).values = [x.label, x.value, x.unit, basisLabels[x.basis]];
    row++;
  }

  /* 2) فقرات العمل */
  const w = wb.addWorksheet("فقرات العمل", { views: [{ rightToLeft: true, state: "frozen", ySplit: 4 }] });
  w.columns = [{ width: 22 }, { width: 46 }, { width: 14 }, { width: 10 }, { width: 14 }, { width: 10 }, { width: 24 }, { width: 50 }];
  title(w, "فقرات العمل والمواد المرتبطة", 8);
  header(w, 4, ["المجموعة", "الفقرة / المادة", "الكمية الصافية", "الهدر %", "الكمية", "الوحدة", "المصدر", "طريقة الحساب والافتراضات"]);
  row = 5;
  for (const g of r.groups) {
    for (const it of g.items) {
      const rr = w.getRow(row++);
      rr.values = [
        groupTitles[g.key],
        it.title,
        "",
        "",
        it.qty ?? "غير محسوبة",
        it.unit,
        basisLabels[it.basis],
        [it.method, ...it.assumptions, it.qty === null && it.missing ? `المعلومة الناقصة: ${it.missing}` : ""].filter(Boolean).join(" | "),
      ];
      rr.font = { bold: true };
      rr.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: SAND } }));
      for (const m of it.materials) {
        w.getRow(row++).values = [groupTitles[g.key], `   ${m.name}`, m.net, m.wastePct, m.qty, m.unit, basisLabels[m.basis], ""];
      }
    }
  }
  w.eachRow((rr) => rr.eachCell((c) => (c.alignment = { vertical: "top", wrapText: true })));

  /* 2ب) الفضاءات وما استُنتج منها */
  if (v2) {
    const sp = wb.addWorksheet("الفضاءات", { views: [{ rightToLeft: true }] });
    sp.columns = [{ width: 18 }, { width: 22 }, { width: 16 }, { width: 10 }, { width: 10 }, { width: 8 }, { width: 12 }, { width: 10 }];
    title(sp, "فضاءات المخطط المعماري", 8);
    header(sp, 4, ["الطابق", "الفضاء", "النوع", "الطول (م)", "العرض (م)", "العدد", "المساحة (م²)", "المصدر"], BLUE);
    row = 5;
    for (const x of d.spaces) {
      sp.getRow(row++).values = [d.floors.find((f) => f.id === x.floorId)?.name ?? "", x.name, labelOf(options.spaceType, x.type), x.length ?? "", x.width ?? "", x.count, Math.round(spaceArea(x) * 100) / 100, x.source === "ai" ? "آلي" : "مراجَع"];
    }
    if (r.spaces?.length) {
      row += 2;
      sp.getRow(row++).getCell(1).value = "ما استنتجته المنصة لكل فضاء (لفضاء واحد) — تقديري وليس تفاصيل تنفيذية";
      const cols = ["الفضاء", "الطابق", "إنارة", "مفاتيح", "برايز", "صاروخية", "تكييف", "تلفزيون", "إنترنت", "كاميرات", "مرحاض", "مغسلة", "شاور", "مغسلة مطبخ", "مصرف أرضي", "الأجهزة المفترضة"];
      header(sp, row++, cols, PURPLE);
      for (const x of r.spaces) {
        sp.getRow(row++).values = [x.count > 1 ? `${x.name} ×${x.count}` : x.name, x.floor, x.lighting, x.switches, x.sockets, x.power, x.ac, x.tv, x.data, x.cameras, x.wc, x.basin, x.shower, x.sink, x.floorDrain, x.appliances.join("، ")];
      }
    }
  }

  /* 3) المعدلات */
  const rt = wb.addWorksheet("المعدلات", { views: [{ rightToLeft: true }] });
  rt.columns = [{ width: 32 }, { width: 22 }, { width: 50 }, { width: 10 }, { width: 50 }, { width: 16 }, { width: 10 }, { width: 14 }];
  title(rt, "معدلات الاستهلاك المستخدمة (لقطة لحظة الإصدار)", 8);
  header(rt, 4, ["المعدل", "الفئة", "القيم", "الهدر %", "المصدر", "الحالة", "الإصدار", "تاريخ التحديث"]);
  row = 5;
  for (const x of e.rates) {
    rt.getRow(row++).values = [
      x.name,
      rateCategoryTitles[x.category],
      x.params.map((p) => `${p.label}: ${p.value} ${p.unit}`).join(" · ") || "—",
      x.wastePct,
      x.source,
      x.approved ? "معتمد" : "بانتظار الاعتماد",
      x.version,
      x.updatedAt,
    ];
  }
  rt.eachRow((rr) => rr.eachCell((c) => (c.alignment = { vertical: "top", wrapText: true })));

  /* 4) الملاحظات */
  const nt = wb.addWorksheet("الملاحظات", { views: [{ rightToLeft: true }] });
  nt.columns = [{ width: 22 }, { width: 110 }];
  title(nt, "المعلومات الناقصة والافتراضات والملاحظات الهندسية", 2);
  row = 4;
  const section = (label: string, items: string[]) => {
    for (const x of items.length ? items : ["—"]) {
      nt.getRow(row).values = [label, x];
      nt.getRow(row).getCell(2).alignment = { wrapText: true };
      row++;
    }
  };
  section("معلومات ناقصة", r.missing);
  section("افتراض", r.assumptions);
  section("ملاحظة هندسية", r.notes);

  const buffer = await wb.xlsx.writeBuffer();
  await audit(user.id, "takeoff.xlsx_downloaded", "takeoff_estimate", e.id);
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${e.number}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
