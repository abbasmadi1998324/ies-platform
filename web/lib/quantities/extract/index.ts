import type { QConfig } from "@/config/quantities";
import { angleDiff, dist, distToSegment, pointInPolygon, area as polyArea, perimeter } from "@/lib/plan/geom";
import { classifySpace, cleanText, isOpenToSky } from "@/lib/plan/text";
import type { Drawing, Pt, Seg } from "@/lib/plan/types";
import { frac, roundTo } from "../core";
import { dflt, emptyModel, openingDefaults, wallDefaults } from "../defaults";
import { wallNo, openingNo, columnNo } from "../engine/walls";
import { roomNo } from "../engine/rooms";
import type { Masonry, OpeningRole, QColumn, QModel, QOpening, QRoom, QStair, QWall, V, WallKind, WetKind } from "../model";
import { checkDimensions, dimensionPairs, type DimCheck } from "../plan/scale";
import { codeTexts, isNameText, readLevels, readSchedule, type ScheduleRow } from "./annotations";
import { findColumns } from "./columns";
import { bucketLines, makeCtx, NON_WALL_LAYER, sOf } from "./lines";
import { findOpenings, type RawOpening } from "./openings";
import { bandRect, labelPoint, unionShells } from "./rooms";
import { refineModel } from "./refine";
import { findStairs } from "./stairs";
import { assembleWalls, closePassages, dropContained, joinWalls, wallPieces, type Joined } from "./walls";

/**
 * الاستخراج التلقائي: رسم + مقياس ⇐ نموذج كميات QModel بالمتر، كل عنصر بمصدر «مستخرجة من المخطط» ودرجة ثقة.
 * الإحداثيات في النموذج بالمتر من الزاوية العليا اليسرى لحدود الرسم (y للأسفل كالرسم)،
 * والتحويل العكسي للعرض: وحدة رسم = متر ÷ mpu + origin.
 */

export const stairNo = (i: number) => `د${i + 1}`;

export type ExtractStats = {
  walls: number;
  external: number;
  internal: number;
  wallLength: number;
  doors: number;
  windows: number;
  openings: number;
  columns: number;
  rooms: number;
  stairs: number;
  footprintArea: number | null;
  footprintPerimeter: number | null;
};

export type ExtractResult = {
  model: QModel;
  origin: Pt;
  mpu: number;
  /** سماكات الجدران المكتشفة (م) */
  thicknesses: number[];
  schedule: (ScheduleRow & { used: number })[];
  levels: number[];
  stairsGeo: { id: string; polygon: Pt[] }[];
  /** دليل كل عنصر (لماذا اعتُبر كذلك) بمعرّفه */
  evidence: Record<string, string>;
  stats: ExtractStats;
  /** مطابقة الأبعاد المكتوبة مع القياس بالمقياس المعتمد (القياسات المتعارضة تُنبَّه) */
  dimCheck: DimCheck[];
  warnings: string[];
};

const plan = <T>(v: T, conf: number): V<T> => ({ v, src: "plan", conf: roundTo(conf, 2) });

/** المضلعات المملوءة التي تصلح جزءاً من جدار: عرضها (ضعف المساحة ÷ أطول ضلع) بين أدنى حد وأقصى سماكة جدار */
function wallFills(polys: Pt[][], tMin: number, tMax: number): Pt[][] {
  return polys.filter((p) => {
    const A = polyArea(p);
    if (!(A > 0)) return false;
    let L = 0;
    for (let i = 0; i < p.length; i++) L = Math.max(L, dist(p[i], p[(i + 1) % p.length]));
    if (p.length > 3) {
      // مستطيل أو مضلع: العرض = المساحة ÷ الطول
      const w = A / L;
      return w >= tMin && w <= tMax * 1.2;
    }
    const h = (2 * A) / L;
    return h >= tMin / 2 && h <= tMax * 1.2;
  });
}
const table = <T>(v: T): V<T> => ({ v, src: "plan-table", conf: null });
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function extractPlan(d: Drawing, mpu: number, cfg: QConfig, name = "مخطط"): ExtractResult {
  const x = makeCtx(d, mpu, cfg);
  const { X, u } = x;
  const warnings: string[] = [];
  const origin = { x: d.bbox.x0, y: d.bbox.y0 };
  const M = (p: Pt): Pt => ({ x: rm((p.x - origin.x) * mpu), y: rm((p.y - origin.y) * mpu) });
  const decimals = cfg.general.decimals.value + 2;
  const rm = (v: number) => Number(v.toFixed(decimals));
  const model = emptyModel(name, cfg);
  const evidence: Record<string, string> = {};
  const empty = (): ExtractResult => ({
    model,
    origin,
    mpu,
    dimCheck: [],
    thicknesses: [],
    schedule: [],
    levels: [],
    stairsGeo: [],
    evidence,
    stats: { walls: 0, external: 0, internal: 0, wallLength: 0, doors: 0, windows: 0, openings: 0, columns: 0, rooms: 0, stairs: 0, footprintArea: null, footprintPerimeter: null },
    warnings,
  });
  if (!(mpu > 0)) {
    warnings.push("المقياس غير معروف: عايِر المخطط قبل الاستخراج.");
    return empty();
  }
  if (d.kind === "pdf-raster" || d.kind === "image") {
    warnings.push("المخطط صورة بلا خطوط متجهة: الاستخراج التلقائي غير متاح له في هذه المرحلة. أدخل العناصر يدوياً في شاشة التصحيح.");
    return empty();
  }

  // 1. استبعاد خطوط الأبعاد
  const dims = dimensionPairs(d, cfg);
  const dimSeg = new Set<Seg>();
  if (dims.length) {
    const ends = new Set(dims.flatMap((p) => [p.a, p.b]));
    for (const s of d.segs) if (ends.has(s.a) && ends.has(s.b)) dimSeg.add(s);
    // خطوط البُعد المقطوعة حول الرقم: أجزاؤها مسجلة في البُعد نفسه، وقد تُقرأ مع وجه جدار قريب كجدار وهمي
    for (const p of dims) for (const s of p.segs ?? []) dimSeg.add(s);
  }
  const base = d.segs.filter((s) => !dimSeg.has(s));
  const wallSegs0 = base.filter((s) => !(s.layer && NON_WALL_LAYER.test(s.layer)));

  // 2. الأعمدة (قبل الجدران حتى لا تُعتبر أضلاعها وجوه جدران)
  const lenOf = (ss: Seg[]) => ss.reduce((s, q) => s + dist(q.a, q.b), 0);
  const totalLen = lenOf(wallSegs0);
  const filled = totalLen > 0 && lenOf(wallSegs0.filter((s) => s.fill)) / totalLen >= frac(X.filledWallShare.value);
  const cols = findColumns(base, filled, x);
  warnings.push(...cols.warnings);
  const colSegs = new Set(cols.columns.flatMap((c) => c.segs));

  // 3. الدرج (قبل الجدران: خطوط الدرجات المتوازية المتقاربة تشبه وجوه جدران)
  const ab = bucketLines(
    base.filter((s) => !colSegs.has(s)),
    x,
  );
  const stairs = findStairs(ab, x);
  const stairSegs = new Set(stairs.flatMap((s) => s.segs));

  // 4. الجدران
  const wallInput = wallSegs0.filter((s) => !colSegs.has(s) && !stairSegs.has(s));
  const wb = bucketLines(wallInput, x);
  const allPieces = wallPieces(wb, x);
  let peaks = allPieces.peaks;
  let contained = dropContained(assembleWalls(allPieces.pieces, x), x);
  /** جدران من خطوط مزدوجة غير مملوءة في مخطط مهشّر: تُقبل فقط إذا اتصلت بجدار من طرفيها */
  const secondary = new Set<(typeof contained.walls)[number]>();
  // الجدران المهشّرة: الأثاث والأدوات الصحية تُرسم بخطوط غير مملوءة فتظهر كجدران رقيقة.
  // الجدران الأساسية تُقرأ من الخطوط المملوءة، ويُضاف إليها كل جدار بخطين غير مملوءين لا يطابق جداراً مهشّراً
  // (بعض المخططات تهشّر الجدران الخارجية وترسم القواطع بخطين فقط)، بشرط أن يتصل طرفاه بجدارين.
  if (filled) {
    const real = wallPieces(bucketLines(wallInput.filter((s) => s.fill), x), x);
    if (real.pieces.length) {
      const B = dropContained(assembleWalls(real.pieces, x), x);
      const overlap = (h: { s0: number; s1: number }, w: { s0: number; s1: number }) => Math.max(0, Math.min(h.s1, w.s1) - Math.max(h.s0, w.s0));
      const covered = (w: (typeof contained.walls)[number]) =>
        B.walls.some((h) => angleDiff(h.th, w.th) < 0.05 && Math.abs(h.c - w.c) <= (h.t + w.t) / 2 && overlap(h, w) >= 0.5 * (w.s1 - w.s0));
      const extra = contained.walls.filter((w) => !covered(w));
      extra.forEach((w) => secondary.add(w));
      const evidence = new Map(B.evidence);
      for (const w of extra) evidence.set(w, contained.evidence.get(w) ?? []);
      contained = { ...contained, walls: [...B.walls, ...extra], evidence };
      peaks = real.peaks;
    }
  }
  const joined = joinWalls(
    contained.walls,
    cols.columns.map((c) => ({ c: c.c, w: c.w, d: c.d })),
    x,
  );
  if (!joined.length) warnings.push("لم تُكتشف جدران: تأكد من المقياس، أو أن الجدران مرسومة بخطين متوازيين. يمكن إدخالها يدوياً في شاشة التصحيح.");
  const evIdx = new Map<number, [number, number][]>();
  contained.evidence.forEach((iv, w) => evIdx.set(contained.walls.indexOf(w), iv));

  // 5. الفتحات
  const rawOps = findOpenings(joined, ab, evIdx, x);

  // خطوط مزدوجة قصيرة غير متصلة بأي جدار من الطرفين = أثاث أو أدوات صحية أو رموز، لا جدران
  const isolated = new Set(
    joined.filter((w, i) => (!w.joined[0] && !w.joined[1] && dist(w.a, w.bEnd) * mpu < X.isolatedMax.value) || (secondary.has(contained.walls[i]) && !(w.joined[0] && w.joined[1]))),
  );
  if (isolated.size) warnings.push(`استُبعدت ${isolated.size} خطوط مزدوجة قصيرة غير متصلة بأي جدار (أثاث أو أدوات صحية أو رموز). إذا كان أحدها جداراً فعلاً أضفه يدوياً.`);
  const kept = joined.filter((w) => !isolated.has(w));

  // 6. الغرف والبصمة
  const bands = kept.map((w) => bandRect(w.band[0], w.band[1], w.t));
  const colRects = cols.columns.map((c) => c.corners);
  // فتحات المرور بلا رمز باب تُغلق بأشرطة وهمية حتى لا تندمج الغرف (لا تدخل البناء)
  const closures = closePassages(kept, x);
  const closureRects = closures.map((c) => bandRect(c.a, c.b, c.t));
  // الجدران المهشّرة كما رُسمت (PDF): المثلثات المملوءة الرقيقة جزء من الجدران فتُضاف للاتحاد كما هي،
  // فتنغلق الغرف بحدود الجدران الفعلية حتى حيث لم يُكتشف الجدار بخطين متوازيين. المساحات المملوءة العريضة
  // (حدائق، تهشير أرضيات) أعرض من أي جدار فتُستبعد.
  const fillParts = filled ? wallFills(d.fills ?? [], u(X.fillWallMin.value), u(cfg.walls.tMax.value)) : [];
  let shells: ReturnType<typeof unionShells> = [];
  try {
    shells = unionShells([...bands, ...colRects, ...closureRects, ...fillParts], x);
  } catch {
    warnings.push("تعذّر حساب اتحاد الجدران (هندسة متداخلة غير منتظمة): لم تُستخرج الغرف والبصمة تلقائياً.");
  }
  const m2 = mpu * mpu;
  // البصمة: الشكل الذي تقع أسماء الغرف داخل فراغاته — لا إطار اللوحة ولا جدول البيانات المرسومان حوله
  const nameTexts = d.texts.filter((t) => isNameText(t.s) && classifySpace(t.s));
  const ownTexts = (sh: (typeof shells)[number]) =>
    nameTexts.filter((t) => sh.holes.some((h) => pointInPolygon(t.p, h)) && !shells.some((o) => o !== sh && o.area < sh.area && pointInPolygon(t.p, o.outer))).length;
  const building = shells.length ? [...shells].sort((a, b) => ownTexts(b) - ownTexts(a) || b.area - a.area)[0] : null;
  const footprint = building?.outer ?? null;
  const inBuilding = (p: Pt, reach: number) => !footprint || pointInPolygon(p, footprint) || footprint.some((q, i) => distToSegment(p, q, footprint[(i + 1) % footprint.length]) <= reach);
  type Space = { poly: Pt[]; name: string; named: boolean; multi: boolean; open: boolean };
  const spaces: Space[] = [];
  for (const sh of shells.filter((sh) => sh === building || (footprint && pointInPolygon(sh.outer[0], footprint))))
    for (const h of sh.holes) {
      const A = polyArea(h) * m2;
      if (A < X.minRoomArea.value || A > X.maxRoomArea.value) continue;
      const inside = d.texts.filter((t) => isNameText(t.s) && pointInPolygon(t.p, h));
      const classified = inside.filter((t) => classifySpace(t.s));
      const pick = (classified.length ? classified : inside).sort((a, b) => b.h - a.h);
      const names = [...new Set(pick.map((t) => cleanText(t.s)))];
      const nm = classified.length > 1 ? [...new Set(classified.map((t) => cleanText(t.s)))].join(" + ") : (names[0] ?? "");
      spaces.push({ poly: h, name: nm, named: !!nm, multi: new Set(classified.map((t) => classifySpace(t.s))).size > 1, open: !!nm && isOpenToSky(nm) });
    }
  if (joined.length && !footprint) warnings.push("لم تُحدد البصمة الخارجية للمبنى.");
  if (joined.length && footprint && !spaces.length) warnings.push("لم تُكتشف غرف مغلقة: قد تكون في الجدران فجوات أعرض من حد الفتحة، أو أن المقياس غير صحيح.");
  const openHoles = spaces.filter((s) => s.open).map((s) => s.poly);

  // 7. تصنيف الجدران وبناء نموذجها
  const lowConf = cfg.general.lowConfidence.value;
  const stdThick: [number, Masonry][] = [
    [cfg.walls.external.value, "brick"],
    [cfg.walls.internal.value, "brick"],
    [cfg.walls.block.value, "block"],
  ];
  type WallOut = { j: Joined; idx: number; q: QWall; mid: Pt; len: number };
  const wallsOut: WallOut[] = joined.map((w, idx) => {
    const tm = Math.round((w.t * mpu) / X.thickRound.value) * X.thickRound.value;
    const nearest = stdThick.map(([t, mat]) => ({ t, mat, e: Math.abs(t - tm) })).sort((a, b) => a.e - b.e)[0];
    const std = nearest.e <= X.thickSnapTol.value;
    const len = dist(w.a, w.bEnd) * mpu;
    let conf = std ? X.confWallStd.value : X.confWallOther.value;
    if (len < X.shortWall.value) conf -= X.confWallShort.value;
    if (!w.joined[0] && !w.joined[1]) conf -= X.confWallShort.value;
    conf = clamp01(conf);
    const mid = { x: (w.a.x + w.bEnd.x) / 2, y: (w.a.y + w.bEnd.y) / 2 };
    let kind: V<WallKind>;
    if (footprint) {
      const nx = -Math.sin(w.th);
      const ny = Math.cos(w.th);
      const off = w.t / 2 + u(X.joinGap.value);
      const side = (k: number) => {
        const p = { x: mid.x + nx * off * k, y: mid.y + ny * off * k };
        return !pointInPolygon(p, footprint) || openHoles.some((h) => pointInPolygon(p, h));
      };
      kind = plan(side(1) || side(-1) ? "external" : "internal", X.confExternal.value);
    } else kind = dflt(Math.abs(tm - cfg.walls.external.value) < Math.abs(tm - cfg.walls.internal.value) ? "external" : "internal");
    const material: V<Masonry> = std ? plan(nearest.mat, X.confMaterial.value) : dflt("brick");
    const q: QWall = {
      id: "",
      a: M(w.a),
      b: M(w.bEnd),
      t: plan(rm(tm), conf),
      kind,
      material,
      underBeam: wallDefaults(kind.v, material.v, cfg).underBeam,
      geo: plan(true as const, conf),
    };
    return { j: w, idx, q, mid, len };
  }).filter((w) => !isolated.has(w.j) && inBuilding(w.mid, w.j.t));
  if (footprint && wallsOut.length < kept.length) warnings.push(`استُبعدت ${kept.length - wallsOut.length} خطوط خارج حدود المبنى (إطار اللوحة أو جدول البيانات).`);
  // ترقيم ثابت: الخارجية أولاً ثم من الأعلى إلى الأسفل ومن اليسار إلى اليمين
  const rowTol = u(cfg.walls.external.value);
  wallsOut.sort((a, b) => (a.q.kind.v === b.q.kind.v ? 0 : a.q.kind.v === "external" ? -1 : 1) || (Math.abs(a.mid.y - b.mid.y) > rowTol ? a.mid.y - b.mid.y : a.mid.x - b.mid.x));
  wallsOut.forEach((w, i) => {
    w.q.id = `w${i + 1}`;
    evidence[w.q.id] = `${wallNo(i)}: وجهان متوازيان بسماكة ${w.q.t.v} م` + (w.j.joined[0] || w.j.joined[1] ? "" : " (غير متصل بجدار آخر)");
  });
  model.walls = wallsOut.map((w) => w.q);
  const wallOf = new Map(wallsOut.map((w) => [w.idx, w]));

  // 8. الأعمدة
  const colsSorted = [...cols.columns].sort((a, b) => (Math.abs(a.c.y - b.c.y) > rowTol ? a.c.y - b.c.y : a.c.x - b.c.x));
  model.columns = colsSorted.map((c, i): QColumn => {
    const id = `c${i + 1}`;
    evidence[id] = `${columnNo(i)}: ${c.evidence}`;
    return { id, c: M(c.c), w: plan(rm(c.w * mpu), X.confColumnHatch.value), d: plan(rm(c.d * mpu), X.confColumnHatch.value), geo: plan(true as const, X.confColumnHatch.value) };
  });

  // أطوال حدود الغرفة الواقعة على أشرطة الإغلاق الوهمية (فتحات مرور بلا جدار) بالمتر
  const openLenOf = (poly: Pt[]) => {
    let L = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (closures.some((c) => distToSegment(mid, c.a, c.b) <= c.t / 2 + u(X.joinGap.value))) L += dist(a, b) * mpu;
    }
    return L;
  };

  // 9. الغرف
  const named = spaces.filter((s) => !s.open);
  named.sort((a, b) => {
    const pa = labelPoint(a.poly);
    const pb = labelPoint(b.poly);
    return Math.abs(pa.y - pb.y) > rowTol ? pa.y - pb.y : pa.x - pb.x;
  });
  const wetOf = (s: Space): V<WetKind | null> => {
    if (!s.named) return dflt(null);
    const use = classifySpace(s.name);
    return plan(use === "bathroom" ? "bath" : use === "kitchen" ? "kitchen" : null, s.multi ? X.confRoomUnnamed.value : X.confWet.value);
  };
  const roomsOut = named.map((s, i): { q: QRoom; poly: Pt[] } => {
    const id = `r${i + 1}`;
    const conf = s.multi ? X.confRoomUnnamed.value : s.named ? X.confRoomNamed.value : X.confRoomUnnamed.value;
    evidence[id] = `${roomNo(i)}: فضاء مغلق بالجدران` + (s.named ? ` يحوي النص «${s.name}»` : " بلا اسم مكتوب") + (s.multi ? " — يحوي أكثر من اسم: قد يكون فضاءين بينهما فتحة عريضة" : "");
    return {
      poly: s.poly,
      q: { id, name: s.name || `فضاء ${i + 1}`, polygon: s.poly.map(M), ...(openLenOf(s.poly) > 0 ? { openLen: rm(openLenOf(s.poly)) } : {}), wet: wetOf(s), floor: dflt("ceramic"), openingIds: [], counterLength: null, geo: plan(true as const, conf) },
    };
  });
  model.rooms = roomsOut.map((r) => r.q);
  model.slabVoids = spaces.filter((s) => s.open).map((s) => ({ name: s.name, polygon: s.poly.map(M) }));
  if (model.slabVoids.length) warnings.push(`فضاءات مكشوفة (${model.slabVoids.map((v) => v.name).join("، ")}) لم تُحسب غرفاً وسُجلت فتحات في السقف.`);

  // 10. الفتحات: الرموز والجدول والأدوار
  const codes = codeTexts(d.texts);
  const sched = readSchedule(d.texts, codes, x);
  for (const c of sched.conflicts) warnings.push(`الرمز ${c} مكرر في جدول الفتحات بأبعاد مختلفة: اعتُمد الصف الأول.`);
  const scheduleCodes = new Set(sched.rows.map((r) => r.p));
  type OpOut = { r: RawOpening; w: WallOut; code?: string; s: number };
  const ops: OpOut[] = rawOps
    .filter((r) => wallOf.has(r.wall))
    .map((r) => ({ r, w: wallOf.get(r.wall)!, s: (r.s0 + r.s1) / 2 }))
    .sort((a, b) => model.walls.indexOf(a.w.q) - model.walls.indexOf(b.w.q) || a.s - b.s);
  // كل نص رمز يُسند لأقرب فتحة متوافقة النوع ضمن نصف القطر
  const codeR = u(X.codeRadius.value);
  const bestFor = new Map<OpOut, { code: string; dd: number }>();
  for (const c of codes) {
    if (scheduleCodes.has(c.p)) continue;
    let best: OpOut | null = null;
    let bd = codeR;
    for (const o of ops) {
      const compatible = o.r.type === "opening" || (c.kind === "door") === (o.r.type === "door");
      if (!compatible) continue;
      const dd = dist(c.p, o.r.center);
      if (dd <= bd) {
        bd = dd;
        best = o;
      }
    }
    if (best && (!bestFor.has(best) || bestFor.get(best)!.dd > bd)) bestFor.set(best, { code: c.code, dd: bd });
  }
  const used = new Map<string, number>();
  const bathPolys = roomsOut.filter((r) => r.q.wet.v === "bath").map((r) => r.poly);
  const nearPoly = (p: Pt, poly: Pt[], reach: number) => poly.some((a, i) => distToSegment(p, a, poly[(i + 1) % poly.length]) <= reach);
  const extDoors = ops.filter((o) => o.r.type === "door" && o.w.q.kind.v === "external");
  const mainDoor = extDoors.sort((a, b) => b.r.s1 - b.r.s0 - (a.r.s1 - a.r.s0))[0];
  model.openings = ops.map((o, i): QOpening => {
    const id = `o${i + 1}`;
    const code = bestFor.get(o)?.code;
    const row = code ? sched.rows.find((r) => r.code === code) : undefined;
    let type = o.r.type;
    if (code && (type === "opening" || o.r.conf < lowConf)) type = code.startsWith("D") || code.startsWith("ب") ? "door" : "window";
    const reach = o.w.j.t / 2 + u(X.joinGap.value);
    const role: OpeningRole = o === mainDoor ? "main" : type === "window" && bathPolys.some((p) => nearPoly(o.r.center, p, reach)) ? "bath" : "normal";
    const def = openingDefaults(type, role, cfg);
    const wm = rm((o.r.s1 - o.r.s0) * mpu);
    if (row) {
      used.set(row.code, (used.get(row.code) ?? 0) + 1);
      if (Math.abs(row.width - wm) / row.width > frac(X.scheduleTolPct.value)) warnings.push(`${openingNo(i)} (${code}): العرض المقاس ${wm} م يختلف عن جدول الفتحات (${row.width} م) — اعتُمد الجدول.`);
    }
    evidence[id] = `${openingNo(i)}: ${o.r.evidence}` + (code ? `، الرمز ${code}` : "") + (row ? `، أبعاده من جدول الفتحات (${row.text})` : "");
    for (const r of roomsOut) if (nearPoly(o.r.center, r.poly, reach)) r.q.openingIds.push(id);
    const sA = sOf(o.w.j.th, o.w.j.a);
    return {
      id,
      wallId: o.w.q.id,
      type,
      role,
      ...(code ? { code } : {}),
      at: rm((o.s - sA) * mpu),
      width: row ? table(rm(row.width)) : plan(wm, o.r.conf),
      height: row ? table(rm(row.height)) : def.height,
      sill: def.sill,
      geo: plan(true as const, o.r.conf),
    };
  });

  // 11. الدرج
  model.stairs = stairs.map((s, i): QStair => {
    const id = `s${i + 1}`;
    evidence[id] = `${stairNo(i)}: ${s.steps} خطوط درجات متساوية التباعد`;
    return {
      id,
      steps: plan(s.steps, X.confStair.value),
      width: plan(rm(s.width * mpu), X.confStair.value),
      riser: dflt(cfg.stairs.riser.value),
      tread: plan(rm(s.tread * mpu), X.confStair.value),
      waist: dflt(cfg.stairs.waist.value),
      landingArea: dflt(0),
    };
  });
  if (stairs.length) warnings.push("عدد الدرجات المكتشف هو عدد خطوط النائمات في المسقط: تأكد منه ومن ارتفاع القائمة (افتراضي).");

  // 12. المناسيب والبصمة
  const levels = [...new Set(readLevels(d.texts, x).map((l) => l.value))].sort((a, b) => a - b);
  if (footprint) model.footprint = { polygon: footprint.map(M), geo: plan(true as const, spaces.length ? X.confExternal.value : X.confGap.value) };

  // 13. التنقيح: أثاث بخطين، جدران مكررة، أبواب من أقواس الدوران
  refineModel(
    { model, evidence, warnings },
    {
      cfg,
      rm,
      fills: filled ? (d.fills ?? []).map((f) => f.map(M)) : null,
      arcs: d.arcs.map((a) => ({ ...a, c: M(a.c), r: a.r * mpu })),
      segs: d.segs.filter((s) => !s.fill).map((s) => ({ a: M(s.a), b: M(s.b) })),
      names: d.texts.filter((t) => isNameText(t.s)).map((t) => ({ s: t.s, p: M(t.p), h: t.h })),
      minRoomArea: X.minRoomArea.value,
      conf: X.confDoorArc.value,
      glassConf: X.confGlass.value,
    },
  );

  const n = (t: string) => model.openings.filter((o) => o.type === t).length;
  const stats: ExtractStats = {
    walls: model.walls.length,
    external: model.walls.filter((w) => w.kind.v === "external").length,
    internal: model.walls.filter((w) => w.kind.v === "internal").length,
    wallLength: rm(model.walls.reduce((s, w) => s + Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), 0)),
    doors: n("door"),
    windows: n("window"),
    openings: n("opening"),
    columns: model.columns.length,
    rooms: model.rooms.length,
    stairs: model.stairs.length,
    footprintArea: footprint ? rm(polyArea(footprint) * m2) : null,
    footprintPerimeter: footprint ? rm(perimeter(footprint) * mpu) : null,
  };
  const lowCount = [...model.walls.map((w) => w.geo.conf), ...model.openings.map((o) => o.geo.conf), ...model.rooms.map((r) => r.geo.conf)].filter((c) => c !== null && c !== undefined && c < lowConf).length;
  if (lowCount) warnings.push(`عناصر بثقة منخفضة (أقل من ${lowConf}): ${lowCount}. تظهر بلون التنبيه — راجعها.`);
  const dimCheck = checkDimensions(d, mpu, cfg).map((c) => ({ ...c, a: M(c.a), b: M(c.b) }));
  const conflicts = dimCheck.filter((c) => !c.ok);
  if (conflicts.length)
    warnings.push(
      `أبعاد مكتوبة لا تطابق القياس بالمقياس المعتمد: ${conflicts.length} من ${dimCheck.length} (${conflicts
        .map((c) => `${rm(c.value)} م مكتوب مقابل ${rm(c.measured)} م مقاس`)
        .join("؛ ")}). راجعها في جدول «مطابقة الأبعاد».`,
    );
  return {
    model,
    origin,
    mpu,
    thicknesses: peaks.map((p) => rm(p * mpu)),
    schedule: sched.rows.map((r) => ({ ...r, width: rm(r.width), height: rm(r.height), used: used.get(r.code) ?? 0 })),
    levels,
    stairsGeo: stairs.map((s, i) => ({ id: `s${i + 1}`, polygon: s.corners.map(M) })),
    evidence,
    stats,
    dimCheck,
    warnings,
  };
}
