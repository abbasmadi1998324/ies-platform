import { brand } from "@/lib/brand";
import { asc, eq } from "drizzle-orm";
import ExcelJS from "exceljs";
import { getDb, schema } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { canView } from "@/lib/requests/core";
import { audit } from "@/lib/audit";

const CLIENT_VISIBLE = ["delivered", "completed", "revision_requested"];

/** تصدير جدول الكميات إلى Excel (ورقة من اليمين لليسار) */
export async function GET(request: Request, ctx: RouteContext<"/api/requests/[id]/boq">) {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response("يجب تسجيل الدخول", { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("غير موجود", { status: 404 });

  const db = await getDb();
  const [req] = await db.select().from(schema.serviceRequests).where(eq(schema.serviceRequests.id, id)).limit(1);
  if (!req || !canView(user, req) || req.serviceCode !== "quantities") return new Response("غير موجود", { status: 404 });
  if (user.role === "client" && !CLIENT_VISIBLE.includes(req.status)) return new Response("غير متاح بعد", { status: 403 });

  const items = await db
    .select()
    .from(schema.quantityItems)
    .where(eq(schema.quantityItems.requestId, req.id))
    .orderBy(asc(schema.quantityItems.sortOrder));

  const withPricing = items.some((i) => i.unitPrice !== null);
  const withWaste = items.some((i) => i.wastePct !== null);

  const wb = new ExcelJS.Workbook();
  wb.creator = brand.fullName;
  wb.created = new Date();
  const ws = wb.addWorksheet("جدول الكميات", { views: [{ rightToLeft: true, state: "frozen", ySplit: 4 }] });

  const columns: { header: string; key: string; width: number }[] = [
    { header: "رقم البند", key: "itemNo", width: 10 },
    { header: "الوصف", key: "description", width: 50 },
    { header: "الوحدة", key: "unit", width: 10 },
    { header: "الكمية", key: "quantity", width: 14 },
    ...(withWaste ? [{ header: "الهدر %", key: "wastePct", width: 10 }, { header: "الكمية مع الهدر", key: "qtyWaste", width: 16 }] : []),
    { header: "الموقع / الطابق", key: "location", width: 18 },
    { header: "مرجع المخطط", key: "drawingRef", width: 16 },
    { header: "أساس القياس", key: "measurementBasis", width: 22 },
    { header: "الافتراضات", key: "assumptions", width: 24 },
    { header: "الملاحظات", key: "notes", width: 24 },
    ...(withPricing ? [{ header: "سعر الوحدة (د.ع)", key: "unitPrice", width: 16 }, { header: "الإجمالي (د.ع)", key: "total", width: 18 }] : []),
  ];

  ws.mergeCells(1, 1, 1, columns.length);
  ws.getCell(1, 1).value = `جدول الكميات — ${req.number ?? ""} — ${req.title ?? ""}`;
  ws.getCell(1, 1).font = { bold: true, size: 14 };
  ws.mergeCells(2, 1, 2, columns.length);
  ws.getCell(2, 1).value = "الكميات محسوبة وفق المخططات والمستندات المقدّمة، وتخضع للمراجعة الهندسية ولا تُعد مطابقة بنسبة 100% للتنفيذ.";
  ws.getCell(2, 1).font = { italic: true, size: 10, color: { argb: "FF6B6B6B" } };

  const headerRow = ws.getRow(4);
  columns.forEach((c, i) => {
    ws.getColumn(i + 1).width = c.width;
    const cell = headerRow.getCell(i + 1);
    cell.value = c.header;
    cell.font = { bold: true, color: { argb: "FF222222" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC6A45C" } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });

  let grand = 0;
  items.forEach((item, idx) => {
    const qty = Number(item.quantity);
    const waste = item.wastePct === null ? null : Number(item.wastePct);
    const qtyWaste = waste === null ? qty : qty * (1 + waste / 100);
    const price = item.unitPrice === null ? null : Number(item.unitPrice);
    const total = price === null ? null : price * qtyWaste;
    if (total) grand += total;
    const values: Record<string, unknown> = {
      ...item,
      quantity: qty,
      wastePct: waste,
      qtyWaste: Number(qtyWaste.toFixed(3)),
      unitPrice: price,
      total: total === null ? null : Math.round(total),
    };
    const row = ws.getRow(5 + idx);
    columns.forEach((c, i) => {
      row.getCell(i + 1).value = (values[c.key] ?? null) as ExcelJS.CellValue;
      row.getCell(i + 1).alignment = { vertical: "top", wrapText: true };
    });
  });

  if (withPricing) {
    const row = ws.getRow(5 + items.length + 1);
    row.getCell(columns.length - 1).value = "الإجمالي";
    row.getCell(columns.length - 1).font = { bold: true };
    row.getCell(columns.length).value = Math.round(grand);
    row.getCell(columns.length).font = { bold: true };
  }

  const buffer = await wb.xlsx.writeBuffer();
  await audit(user.id, "boq.exported", "service_request", req.id);
  const fileName = `BOQ-${req.number ?? req.id}.xlsx`;
  void request;
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
