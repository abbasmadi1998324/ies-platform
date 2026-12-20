import type { QConfig } from "@/config/quantities";
import { degToRad } from "../geom";
import type { QModel, Pt } from "../model";

/**
 * ربط الجدران بالغرف — هندسة صافية بلا تقدير:
 *  حدود الغرفة الصافية تقع على وجه الجدار، فمحور الجدار يبعد عن ضلع الغرفة نصف السماكة.
 *  الضلع «على» الجدار إذا كان موازياً له (فرق الزاوية ≤ 5°) وبُعد محور الجدار عنه ≤ نصف السماكة + تسامح،
 *  وطول الارتباط = طول تداخل إسقاط الضلع على محور الجدار.
 * النتيجة: لكل جدار الغرف التي يحدّها وطول كل حدّ، ولكل غرفة جدرانها وأطوالها.
 * الجدار المشترك يظهر في غرفتين لكنه يُحسب في الإجمالي مرة واحدة (إجمالي المشروع من جدول الجدران، لا من مجموع الغرف).
 */

export type Link = { wallId: string; roomId: string; length: number };

function angleOf(a: Pt, b: Pt) {
  return Math.atan2(b.y - a.y, b.x - a.x);
}
function parallel(a1: number, a2: number, tol: number) {
  let d = Math.abs(a1 - a2) % Math.PI;
  if (d > Math.PI / 2) d = Math.PI - d;
  return d <= tol;
}

/** التسامحات من config/quantities.ts (المجموعة walls) */
export function wallRoomLinks(m: QModel, cfg: QConfig): Link[] {
  const ANGLE_TOL = degToRad(cfg.walls.parallelTolerance.value);
  const FACE_TOL = cfg.walls.roomFaceTolerance.value;
  const MIN_LINK = cfg.walls.roomLinkMin.value;
  const out: Link[] = [];
  for (const w of m.walls) {
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
    if (!(L > 0)) continue;
    const ux = (w.b.x - w.a.x) / L;
    const uy = (w.b.y - w.a.y) / L;
    const aw = angleOf(w.a, w.b);
    const reach = w.t.v / 2 + FACE_TOL;
    for (const r of m.rooms) {
      const P = r.polygon;
      let len = 0;
      for (let i = 0; i < P.length; i++) {
        const p = P[i];
        const q = P[(i + 1) % P.length];
        if (!parallel(aw, angleOf(p, q), ANGLE_TOL)) continue;
        // بُعد منتصف الضلع عن محور الجدار (عمودياً)
        const mx = (p.x + q.x) / 2 - w.a.x;
        const my = (p.y + q.y) / 2 - w.a.y;
        const off = Math.abs(mx * -uy + my * ux);
        if (off > reach) continue;
        // تداخل الإسقاطين على محور الجدار
        const s1 = (p.x - w.a.x) * ux + (p.y - w.a.y) * uy;
        const s2 = (q.x - w.a.x) * ux + (q.y - w.a.y) * uy;
        // الجدار يمتد نصف سماكة الجدار المتعامد عند طرفيه؛ نسمح بتجاوز بسيط
        const lo = Math.max(Math.min(s1, s2), -reach);
        const hi = Math.min(Math.max(s1, s2), L + reach);
        if (hi > lo) len += hi - lo;
      }
      if (len >= MIN_LINK) out.push({ wallId: w.id, roomId: r.id, length: len });
    }
  }
  return out;
}

