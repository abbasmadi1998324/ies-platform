import type { Drawing, Pt, SheetInfo } from "@/lib/plan/types";

/**
 * فصل المخططات المتعددة في ملف واحد (لوحة أوتوكاد فيها عشرات المساقط، أو صفحة PDF فيها مسقطان).
 * بدون هذا يُعامَل الملف كله مسقطاً واحداً فتختلط جدران المخططات وتخرج الكميات خاطئة.
 *
 * الطريقة (هندسية بحتة، بلا ذكاء اصطناعي):
 *  1. شبكة إشغال للرسم: كل خلية يمر بها خط أو قوس تُعلَّم.
 *  2. تمديد الخلايا المعلَّمة بمسافة الفصل، ثم وسم المكونات المتصلة ⇐ كل مكوّن «لوحة».
 *  3. داخل كل لوحة تُحذف خطوط الإطار (أطول من نصف بُعد اللوحة) ويعاد الفصل بمسافة أصغر،
 *     فينفصل المسقطان المرسومان داخل إطار واحد، ويُستبعد جدول العنوان (لا أقواس أبواب فيه وخطوطه قليلة).
 *  4. الترتيب: صفوفاً من الأعلى للأسفل، وداخل الصف من اليسار لليمين.
 * المخرجات صناديق بوحدات الرسم؛ القصّ نفسه في cropDrawing.
 */

export type Box = { x0: number; y0: number; x1: number; y1: number };
/** title: اسم المخطط من نص قريب؛ spaces: أسماء فضاءات داخله؛ outline: خطوط مبسطة للمعاينة [x1,y1,x2,y2,...] */
export type Sheet = SheetInfo & { arcs: number };

const GRID_MAX = 1600;
/** شبكة الفصل داخل اللوحة الواحدة (أصغر: اللوحة نفسها صغيرة) */
const GRID_IN = 500;
const MIN_SEGS = 30;
/** مسافة الفصل بين لوحتين كنسبة من قطر الرسم */
const GAP_TOP = 0.0025;
/** مسافة الفصل بين مسقطين داخل لوحة كنسبة من قطر اللوحة */
const GAP_IN = 0.012;
const OUTLINE_MAX = 160;

type Item = { a: Pt; b: Pt };

function boxOf(items: Item[]): Box {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const s of items)
    for (const p of [s.a, s.b]) {
      if (p.x < x0) x0 = p.x;
      if (p.y < y0) y0 = p.y;
      if (p.x > x1) x1 = p.x;
      if (p.y > y1) y1 = p.y;
    }
  return { x0, y0, x1, y1 };
}

/** وسم المكونات: إشغال ⇐ تمديد مربّع بنصف قطر r خلية ⇐ مكونات رباعية الاتصال. يعيد رقم المكوّن لكل عنصر. */
function cluster(items: Item[], box: Box, gap: number, grid = GRID_MAX): number[] {
  const w = box.x1 - box.x0 || 1;
  const h = box.y1 - box.y0 || 1;
  const cell = Math.max(w, h) / grid;
  const W = Math.max(1, Math.ceil(w / cell) + 1);
  const H = Math.max(1, Math.ceil(h / cell) + 1);
  const r = Math.max(1, Math.round(gap / cell / 2));
  const occ = new Uint8Array(W * H);
  const cx = (x: number) => Math.min(W - 1, Math.max(0, Math.floor((x - box.x0) / cell)));
  const cy = (y: number) => Math.min(H - 1, Math.max(0, Math.floor((y - box.y0) / cell)));
  for (const s of items) {
    const n = Math.max(1, Math.ceil(Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) / cell));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      occ[cy(s.a.y + (s.b.y - s.a.y) * t) * W + cx(s.a.x + (s.b.x - s.a.x) * t)] = 1;
    }
  }
  // تمديد قابل للفصل: أفقي ثم عمودي (مجموع منزلق)
  const tmp = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    let run = 0;
    const row = y * W;
    for (let x = 0; x < W + r; x++) {
      if (x < W) run += occ[row + x];
      if (x - 2 * r - 1 >= 0) run -= occ[row + x - 2 * r - 1];
      const at = x - r;
      if (at >= 0 && at < W) tmp[row + at] = run > 0 ? 1 : 0;
    }
  }
  const dil = new Uint8Array(W * H);
  for (let x = 0; x < W; x++) {
    let run = 0;
    for (let y = 0; y < H + r; y++) {
      if (y < H) run += tmp[y * W + x];
      if (y - 2 * r - 1 >= 0) run -= tmp[(y - 2 * r - 1) * W + x];
      const at = y - r;
      if (at >= 0 && at < H) dil[at * W + x] = run > 0 ? 1 : 0;
    }
  }
  const lab = new Int32Array(W * H).fill(-1);
  let n = 0;
  const stack: number[] = [];
  for (let i = 0; i < W * H; i++) {
    if (!dil[i] || lab[i] >= 0) continue;
    lab[i] = n;
    stack.push(i);
    while (stack.length) {
      const j = stack.pop()!;
      const x = j % W;
      const y = (j - x) / W;
      if (x > 0 && dil[j - 1] && lab[j - 1] < 0) (lab[j - 1] = n), stack.push(j - 1);
      if (x < W - 1 && dil[j + 1] && lab[j + 1] < 0) (lab[j + 1] = n), stack.push(j + 1);
      if (y > 0 && dil[j - W] && lab[j - W] < 0) (lab[j - W] = n), stack.push(j - W);
      if (y < H - 1 && dil[j + W] && lab[j + W] < 0) (lab[j + W] = n), stack.push(j + W);
    }
    n++;
  }
  return items.map((s) => lab[cy((s.a.y + s.b.y) / 2) * W + cx((s.a.x + s.b.x) / 2)]);
}

function groups<T extends Item>(items: T[], ids: number[]): T[][] {
  const m = new Map<number, T[]>();
  items.forEach((s, i) => {
    const k = ids[i];
    if (k < 0) return;
    let g = m.get(k);
    if (!g) m.set(k, (g = []));
    g.push(s);
  });
  return [...m.values()];
}

const inBox = (p: Pt, b: Box, m = 0) => p.x >= b.x0 - m && p.x <= b.x1 + m && p.y >= b.y0 - m && p.y <= b.y1 + m;

type Part = { items: (Item & { arc?: boolean })[]; box: Box };

/** تقسيم لوحة واحدة إلى مساقطها: حذف الإطار ثم فصل أدق */
function split(part: Part, depth = 0): Part[] {
  const { box } = part;
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  const inner = part.items.filter((s) => {
    const dx = Math.abs(s.b.x - s.a.x);
    const dy = Math.abs(s.b.y - s.a.y);
    return !(dx > w * 0.5 || dy > h * 0.5);
  });
  if (inner.length < MIN_SEGS) return [part];
  const ib = boxOf(inner);
  const ids = cluster(inner, ib, Math.hypot(ib.x1 - ib.x0, ib.y1 - ib.y0) * GAP_IN, GRID_IN);
  const kids = groups(inner, ids)
    .map((items) => ({ items, box: boxOf(items) }))
    .filter((k) => k.items.length >= MIN_SEGS);
  if (!kids.length) return [part];
  if (kids.length === 1) {
    // بقي جزء واحد: قد يكون إطاراً داخلياً (إطار مزدوج) ⇐ نعيد المحاولة عليه حتى عمق محدود
    const k = kids[0];
    const shrunk = k.items.length < part.items.length;
    return shrunk && depth < 4 ? split(k, depth + 1) : [part];
  }
  const arcsOf = (k: Part) => k.items.filter((s) => s.arc).length;
  const most = Math.max(...kids.map((k) => k.items.length));
  // المسقط: خطوط كثيرة نسبياً وفيه أقواس أبواب؛ جدول العنوان والملاحظات تُستبعد
  const plans = kids.filter((k) => k.items.length >= most * 0.15 && arcsOf(k) >= 1);
  if (!plans.length) return [part];
  // لوحات متلاصقة: كل جزء قد يكون بدوره إطاراً فيه مساقط ⇐ تقسيم متكرر بعمق محدود
  return depth >= 3 ? plans : plans.flatMap((k) => split(k, depth + 1));
}

const TITLE_RE = /(مخطط|مسقط|طابق|الطابق|الأرضي|الاول|الأول|الثاني|سطح|plan|floor|ground|first|second|roof)/i;
const SPACE_RE = /(غرفة|نوم|صالة|استقبال|مطبخ|حمام|صحيات|مرافق|موزع|ممر|مخزن|كراج|حديقة|بهو|معيشة|ضيوف|سلم|درج)/;

/**
 * يعيد المخططات المنفصلة في الرسم، أو مصفوفة فارغة إذا كان فيه مخطط واحد (لا حاجة للاختيار).
 */
export function findSheets(d: Drawing): Sheet[] {
  if (d.segs.length < MIN_SEGS * 2) return [];
  const items: (Item & { arc?: boolean })[] = d.segs.map((s) => ({ a: s.a, b: s.b }));
  // القوس كوترين (بداية⇐منتصف⇐نهاية): صندوقه الكامل قد يكون أكبر بكثير من المرسوم فعلاً فيربط مساقط متباعدة
  for (const a of d.arcs) {
    let sweep = a.a1 - a.a0;
    if (sweep <= 0) sweep += 2 * Math.PI;
    const at = (t: number) => ({ x: a.c.x + a.r * Math.cos(t), y: a.c.y + a.r * Math.sin(t) });
    const p0 = at(a.a0);
    const pm = at(a.a0 + sweep / 2);
    const p1 = at(a.a0 + sweep);
    items.push({ a: p0, b: pm, arc: true }, { a: pm, b: p1 });
  }
  const all = boxOf(items);
  const diag = Math.hypot(all.x1 - all.x0, all.y1 - all.y0);
  if (!(diag > 0)) return [];
  const top = groups(items, cluster(items, all, diag * GAP_TOP))
    .map((g) => ({ items: g, box: boxOf(g) }))
    .filter((g) => g.items.length >= MIN_SEGS);
  const raw = top.flatMap((g) => split(g)).filter((p) => p.items.some((s) => s.arc));
  // المساقط الحقيقية متقاربة الحجم؛ الأجزاء الصغيرة جداً قياساً بأكبرها (خانات جدول، رموز، تفاصيل) تُستبعد
  const sz = (p: Part) => Math.max(p.box.x1 - p.box.x0, p.box.y1 - p.box.y0);
  const big = Math.max(0, ...raw.map(sz));
  // شريط طويل جداً (نسبة أبعاده فوق 4) جدول عنوان أو مقطع، لا مسقط
  const aspect = (p: Part) => {
    const w = p.box.x1 - p.box.x0;
    const h = p.box.y1 - p.box.y0;
    return Math.max(w, h) / Math.max(Math.min(w, h), 1e-9);
  };
  const parts = raw.filter((p) => sz(p) >= big * 0.25 && p.items.length >= MIN_SEGS && aspect(p) <= 4);
  if (parts.length <= 1) return [];

  // ترتيب القراءة: صفوف بحسب تداخل المدى العمودي
  parts.sort((p, q) => p.box.y0 - q.box.y0);
  const rows: Part[][] = [];
  for (const p of parts) {
    const row = rows.find((r) => r.some((q) => Math.min(p.box.y1, q.box.y1) - Math.max(p.box.y0, q.box.y0) > 0.4 * Math.min(p.box.y1 - p.box.y0, q.box.y1 - q.box.y0)));
    if (row) row.push(p);
    else rows.push([p]);
  }
  const ordered = rows.flatMap((r) => r.sort((p, q) => p.box.x0 - q.box.x0));

  return ordered.map((p) => {
    const b = p.box;
    const size = Math.max(b.x1 - b.x0, b.y1 - b.y0);
    // العنوان: نص مطابق داخل المسقط أو تحته مباشرة (ضمن 15% من حجمه)، والأقرب للمركز السفلي أولاً
    const near = d.texts.filter((t) => inBox(t.p, { ...b, y1: b.y1 + size * 0.15 }, size * 0.02));
    const mid = { x: (b.x0 + b.x1) / 2, y: b.y1 };
    const title =
      near
        .filter((t) => TITLE_RE.test(t.s) && t.s.trim().length >= 5 && !SPACE_RE.test(t.s))
        .sort((s, t) => Math.hypot(s.p.x - mid.x, s.p.y - mid.y) - Math.hypot(t.p.x - mid.x, t.p.y - mid.y))[0]
        ?.s.trim() ?? null;
    const spaces = [...new Set(near.filter((t) => inBox(t.p, b) && SPACE_RE.test(t.s)).map((t) => t.s.trim()))].slice(0, 6);
    const segs = p.items.filter((s) => !s.arc);
    const outline = [...segs]
      .sort((s, t) => Math.hypot(t.b.x - t.a.x, t.b.y - t.a.y) - Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y))
      .slice(0, OUTLINE_MAX)
      .flatMap((s) => [s.a.x, s.a.y, s.b.x, s.b.y].map((v) => Number(v.toFixed(3))));
    return { box: b, title, spaces, segs: segs.length, arcs: p.items.filter((s) => s.arc).length, outline };
  });
}

/** قصّ الرسم على صندوق مخطط واحد (بهامش صغير)، مع إبقاء كل ما يقع داخله فقط */
export function cropDrawing(d: Drawing, b: Box): Drawing {
  const m = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.01;
  const ib = (p: Pt) => inBox(p, b, m);
  const segs = d.segs.filter((s) => ib(s.a) && ib(s.b));
  return {
    ...d,
    segs,
    fills: d.fills?.filter((poly) => poly.every(ib)),
    arcs: d.arcs.filter((a) => ib(a.c)),
    texts: d.texts.filter((t) => ib(t.p)),
    dims: d.dims.filter((x) => ib(x.a) && ib(x.b)),
    blocks: d.blocks.filter((x) => ib(x.p)),
    bbox: { x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m },
  };
}
