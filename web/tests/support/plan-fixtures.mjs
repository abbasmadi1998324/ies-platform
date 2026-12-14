/**
 * مولّدات ملفات مخططات اختبار بقيم معروفة (بلا ملفات عملاء):
 * - buildPdf: PDF بسيط بخطوط ونصوص Helvetica، وصفحة «ممسوحة» (صورة رمادية بلا خطوط متجهة).
 * - planPage: مسقط 10 × 8 م بمقياس 1:drawScale، وثلاثة أبعاد مكتوبة (10.00، 4.50، 5.50) ونص «SCALE 1:writtenScale».
 * - buildDxf: مسقط 10 × 8 م بالمليمتر مع ثلاثة أبعاد مكتوبة و$INSUNITS = 4.
 */

export const MM = 72 / 25.4; // نقطة لكل ملم

export function buildPdf(pages) {
  const objs = [];
  const add = (s) => objs.push(s);
  const catalog = add("");
  const pagesObj = add("");
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const kids = [];
  for (const p of pages) {
    const stream = p.image ? "q 595 0 0 842 0 0 cm /Im1 Do Q" : p.content;
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    let res = `/Font << /F1 ${font} 0 R >>`;
    if (p.image) {
      const img = add(`<< /Type /XObject /Subtype /Image /Width 4 /Height 4 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 16 >>\nstream\n${"\x80".repeat(16)}\nendstream`);
      res += ` /XObject << /Im1 ${img} 0 R >>`;
    }
    kids.push(add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 595 842] /Resources << ${res} >> /Contents ${content} 0 R >>`));
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;
  let out = "%PDF-1.4\n";
  const offs = [];
  objs.forEach((o, i) => {
    offs.push(Buffer.byteLength(out, "latin1"));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Uint8Array(Buffer.from(out, "latin1"));
}

export function planPage(drawScale, writtenScale) {
  const k = (1000 / drawScale) * MM; // نقطة لكل متر
  const x0 = 100;
  const y0 = 400;
  const W = 10 * k;
  const H = 8 * k;
  const ln = (a, b, c, d) => `${a.toFixed(3)} ${b.toFixed(3)} m ${c.toFixed(3)} ${d.toFixed(3)} l S\n`;
  let s = "0.5 w\n";
  s += ln(x0, y0, x0 + W, y0) + ln(x0 + W, y0, x0 + W, y0 + H) + ln(x0 + W, y0 + H, x0, y0 + H) + ln(x0, y0 + H, x0, y0);
  // خطوط داخلية كافية ليُعتبر الملف متجهياً
  for (let i = 1; i < 40; i++) s += ln(x0 + (W * i) / 40, y0 + H * 0.45, x0 + (W * i) / 40, y0 + H * 0.55);
  const fs = 8;
  const text = (str, cx, baseline) => {
    const w = str.length * fs * 0.556; // عرض تقريبي لأرقام Helvetica
    return `BT /F1 ${fs} Tf ${(cx - w / 2).toFixed(3)} ${baseline.toFixed(3)} Td (${str}) Tj ET\n`;
  };
  s += ln(x0, y0 - 20, x0 + W, y0 - 20) + text("10.00", x0 + W / 2, y0 - 18);
  s += ln(x0, y0 + H + 20, x0 + 4.5 * k, y0 + H + 20) + text("4.50", x0 + 2.25 * k, y0 + H + 22);
  s += ln(x0 + 4.5 * k, y0 + H + 20, x0 + W, y0 + H + 20) + text("5.50", x0 + 7.25 * k, y0 + H + 22);
  s += text(`SCALE 1:${writtenScale}`, 300, 100);
  return { content: s, k, x0, y0, W, H };
}

export function buildDxf() {
  const L = (x1, y1, x2, y2, layer = "WALLS") => `0\nLINE\n8\n${layer}\n10\n${x1}\n20\n${y1}\n30\n0\n11\n${x2}\n21\n${y2}\n31\n0\n`;
  const T = (s, x, y) => `0\nTEXT\n8\nDIM\n10\n${x}\n20\n${y}\n30\n0\n40\n250\n1\n${s}\n72\n1\n11\n${x}\n21\n${y}\n31\n0\n`;
  const lay = (n) => `0\nLAYER\n2\n${n}\n70\n0\n62\n7\n6\nCONTINUOUS\n`;
  return (
    "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1015\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n" +
    "0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n3\n" +
    lay("0") +
    lay("WALLS") +
    lay("DIM") +
    "0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n" +
    L(0, 0, 10000, 0) +
    L(10000, 0, 10000, 8000) +
    L(10000, 8000, 0, 8000) +
    L(0, 8000, 0, 0) +
    L(0, -1000, 10000, -1000, "DIM") +
    T("10000", 5000, -850) +
    L(0, 9000, 4500, 9000, "DIM") +
    T("4500", 2250, 9150) +
    L(4500, 9000, 10000, 9000, "DIM") +
    T("5500", 7250, 9150) +
    "0\nENDSEC\n0\nEOF\n"
  );
}
