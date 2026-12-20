import { bandRect, centroid, area } from "./geom";
import { roomNo } from "./engine/rooms";
import { wallNo } from "./engine/walls";
import type { QModel } from "./model";

/**
 * المسقط المستخرج كصورة SVG نصية للتقرير (بلا مكتبات ولا متصفح): الغرف بأرقامها ومساحاتها،
 * والجدران بلون نوعها وأرقامها، فتطابق أرقامُ الصورة أرقامَ الجداول.
 */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const FILLS = ["#EEF3FA", "#F5EFE6", "#EEF6F0", "#F7F1F7", "#F2F4F6", "#FBF6E9"];

/** clean: أسماء الغرف ومساحاتها فقط، بلا أرقام الجدران (تقرير الزبون) */
export function planSvg(m: QModel, clean = false): string {
  const pts = [...(m.footprint?.polygon ?? []), ...m.walls.flatMap((w) => [w.a, w.b]), ...m.rooms.flatMap((r) => r.polygon)];
  if (!pts.length) return "";
  const pad = 0.6;
  const x0 = Math.min(...pts.map((p) => p.x)) - pad;
  const x1 = Math.max(...pts.map((p) => p.x)) + pad;
  const y0 = Math.min(...pts.map((p) => p.y)) - pad;
  const y1 = Math.max(...pts.map((p) => p.y)) + pad;
  const W = x1 - x0;
  const H = y1 - y0;
  const fs = Math.max(0.22, Math.max(W, H) / 55);
  const n = (v: number) => v.toFixed(3);
  const path = (poly: { x: number; y: number }[]) => poly.map((p, i) => `${i ? "L" : "M"}${n(p.x)} ${n(p.y)}`).join(" ") + "Z";
  const parts: string[] = [];
  m.rooms.forEach((r, i) => {
    const c = centroid(r.polygon);
    parts.push(`<path d="${path(r.polygon)}" fill="${FILLS[i % FILLS.length]}" stroke="#9AA4B2" stroke-width="${n(fs / 12)}"/>`);
    if (clean) {
      parts.push(`<text x="${n(c.x)}" y="${n(c.y)}" font-size="${n(fs)}" text-anchor="middle" fill="#1B2433" font-weight="700">${esc(r.name || roomNo(i))}</text>`);
      parts.push(`<text x="${n(c.x)}" y="${n(c.y + fs * 1.2)}" font-size="${n(fs * 0.9)}" text-anchor="middle" fill="#0B2545">${area(r.polygon).toFixed(1)} م²</text>`);
    } else {
      parts.push(`<text x="${n(c.x)}" y="${n(c.y)}" font-size="${n(fs)}" text-anchor="middle" fill="#0B2545" font-weight="700">${roomNo(i)} · ${area(r.polygon).toFixed(1)} م²</text>`);
      if (r.name) parts.push(`<text x="${n(c.x)}" y="${n(c.y + fs * 1.2)}" font-size="${n(fs * 0.8)}" text-anchor="middle" fill="#5A6473">${esc(r.name)}</text>`);
    }
  });
  m.walls.forEach((w, i) => {
    const color = w.kind.v === "external" ? "#B3261E" : "#1E5AA8";
    parts.push(`<path d="${path(bandRect(w.a, w.b, Math.max(w.t.v, 0.05)))}" fill="${color}" fill-opacity="0.9"/>`);
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
    const k = (w.t.v / 2 + fs * 0.7) / L;
    const lx = (w.a.x + w.b.x) / 2 + (w.b.y - w.a.y) * k;
    const ly = (w.a.y + w.b.y) / 2 - (w.b.x - w.a.x) * k;
    if (!clean) parts.push(`<text x="${n(lx)}" y="${n(ly + fs / 3)}" font-size="${n(fs * 0.75)}" text-anchor="middle" fill="#1B2433" font-weight="700">${wallNo(i)}</text>`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(x0)} ${n(y0)} ${n(W)} ${n(H)}" direction="rtl" style="width:100%;max-height:150mm" font-family="IES Sans, Tahoma, sans-serif">${parts.join("")}</svg>`;
}
