import type { QConfig } from "@/config/quantities";
import { fmtN, line, sum, type S } from "../core";
import { area } from "../geom";
import type { BarN, BarS, Line, QModel, RebarInput } from "../model";
import type { OpeningCalc } from "./walls";

/**
 * حصر حديد التسليح من البيانات الإنشائية الفعلية (ديسمبر 2026).
 *
 * لا نِسب تقديرية ولا قيم مفترضة: كل رقم إما من المخطط (أطوال الأسس، مساحة السقف، الفتحات) أو يدخله المستخدم.
 * إذا نقصت معلومة يُذكر ما ينقص بالضبط ولا يُحسب العنصر.
 *
 * المعادلات (القطر d بالملم، الأطوال بالمتر):
 *  وزن المتر = d² ÷ 162 كغم
 *  طول التراكب = معامل التراكب × d ÷ 1000؛ التثبيت = معامل التثبيت × d ÷ 1000؛ الخطاف = معامل الخطاف × d ÷ 1000
 *  عدد التراكبات في السيخ = ⌈طول السيخ ÷ طول السيخ التجاري⌉ − 1 (إن زاد طوله عن السيخ التجاري)
 *  عدد الأسياخ بالتباعد = ⌊(البعد − 2 × الغطاء) ÷ التباعد⌋ + 1
 *  الأسس الشريطية: طولي = العدد × (الطول الكلي + التراكبات)، عرضي = (⌊الطول ÷ s⌋ + 1) × (العرض − 2غ + 2خطاف)
 *  القواعد: لكل اتجاه = عدد الأسياخ × (البعد − 2غ + 2خطاف) × عدد القواعد
 *  الحصيرة والسقف: لكل طبقة ولكل اتجاه = عدد الأسياخ × (الطول − 2غ + 2خطاف + التراكبات)
 *    (السقف من مستطيل البصمة المحيط × نسبة مساحة السقف الفعلية إلى مساحة المستطيل)
 *  الأعمدة: طولي = العدد × (الارتفاع + تثبيت + تراكب)، الأتاري = (⌊الارتفاع ÷ s⌋ + 1) × [2(ب + ع − 4غ) + 2خطاف]
 *  الجسور: علوي/سفلي = العدد × (الطول + 2 تثبيت + التراكبات)، الأتاري = (⌊الطول ÷ s⌋ + 1) × [2(ب + ع − 4غ) + 2خطاف]
 *  الأعتاب: لكل فتحة = العدد × (طول العتب − 2غ + 2خطاف)
 */

export type DetailResult = { lines: Line[]; done: Set<string>; missing: string[]; totalKg: number };

const MM = 1000;
const ok = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

export function detailedRebar(m: QModel, cfg: QConfig, openings: OpeningCalc[]): DetailResult {
  const R: RebarInput | undefined = m.rebar;
  const out: DetailResult = { lines: [], done: new Set(), missing: [], totalKg: 0 };
  if (!R) return out;
  const dec = cfg.general.decimals.value;
  const f = (x: number) => fmtN(x, dec);
  const div = cfg.rebar.weightDivisor.value;
  const from: S = { src: "user", conf: null };
  const G = R.general ?? {};

  /* المعاملات العامة مطلوبة لأي عنصر */
  const gMissing: string[] = [];
  if (!ok(G.cover)) gMissing.push("الغطاء الخرساني (سم)");
  if (!ok(G.lap)) gMissing.push("طول التراكب (× القطر)");
  if (!ok(G.anchor)) gMissing.push("طول التثبيت (× القطر)");
  if (!ok(G.hook)) gMissing.push("طول الخطاف (× القطر)");
  if (!ok(G.stock)) gMissing.push("طول السيخ التجاري (م)");
  const anyElement = !!(R.strips || R.footings?.length || R.raft || R.columns?.length || R.beams?.length || R.slab || R.lintels || R.stairs?.length);
  if (gMissing.length) {
    if (anyElement) out.missing.push(`بيانات التسليح العامة ناقصة: ${gMissing.join("، ")}. لا يُحسب أي عنصر قبل إدخالها.`);
    return out;
  }
  const cover = G.cover! / 100;
  const lapL = (d: number) => (G.lap! * d) / MM;
  const anch = (d: number) => (G.anchor! * d) / MM;
  const hook = (d: number) => (G.hook! * d) / MM;
  const stock = G.stock!;
  const kgm = (d: number) => (d * d) / div;
  /** عدد التراكبات اللازمة لسيخ بطول L */
  const laps = (L: number) => (L > stock ? Math.ceil(L / stock) - 1 : 0);
  const bySpacing = (span: number, s: number) => Math.floor(Math.max(0, span - 2 * cover) / s) + 1;

  type Group = { label: string; d: number; count: number; len: number; how: string };
  const push = (key: string, title: string, refs: string[], groups: Group[]) => {
    if (!groups.length) return;
    const kg = sum(groups.map((g) => g.count * g.len * kgm(g.d)));
    out.totalKg += kg;
    out.done.add(key);
    out.lines.push(
      line(cfg, {
        key: `rebar.${key}`,
        title: `حديد ${title}`,
        unit: "كغم",
        net: kg,
        from,
        refs,
        formula: groups.map((g) => `${g.label}: ${g.how} ⇐ ${f(g.count)} × ${f(g.len)} م × ${g.d}²÷${f(div)} = ${f(g.count * g.len * kgm(g.d))} كغم`).join("؛ "),
      }),
    );
    // تفصيل الأقطار (يُستخدم في الملخص ولا يدخل جدول الكميات)
    for (const d of [...new Set(groups.map((g) => g.d))].sort((a, b) => a - b)) {
      const gs = groups.filter((g) => g.d === d);
      const len = sum(gs.map((g) => g.count * g.len));
      out.lines.push(
        line(cfg, {
          key: `rebar.${key}.d${d}`,
          title: `  ${title} — قطر ${d} ملم`,
          unit: "كغم",
          net: len * kgm(d),
          from,
          formula: `${f(len)} م × ${d}²÷${f(div)}`,
        }),
      );
    }
  };
  const need = (title: string, fields: string[]) => {
    if (fields.length) out.missing.push(`${title}: ينقص ${fields.join("، ")}`);
    return fields.length === 0;
  };
  const chkN = (b: BarN | undefined, label: string, miss: string[]) => {
    if (!ok(b?.n)) miss.push(`عدد أسياخ ${label}`);
    if (!ok(b?.d)) miss.push(`قطر ${label}`);
  };
  const chkS = (b: BarS | undefined, label: string, miss: string[]) => {
    if (!ok(b?.d)) miss.push(`قطر ${label}`);
    if (!ok(b?.s)) miss.push(`تباعد ${label}`);
  };
  const stirrupLen = (b: number, h: number, d: number) => 2 * (b + h - 4 * cover) + 2 * hook(d);

  /* الأسس الشريطية */
  if (R.strips) {
    const S0 = R.strips;
    const stripLen = S0.length ?? sum(m.foundations.strips.filter((s) => s.kind === "strip").map((s) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y)));
    const miss: string[] = [];
    if (!ok(stripLen)) miss.push("الطول الكلي للأسس (م)");
    if (!ok(S0.width)) miss.push("عرض الأساس (م)");
    chkN(S0.long, "الحديد الطولي", miss);
    chkS(S0.trans, "الحديد العرضي", miss);
    if (need("الأسس الشريطية", miss)) {
      const L = stripLen!;
      const dL = S0.long!.d!;
      const nLaps = laps(L);
      const longLen = L + nLaps * lapL(dL);
      const dT = S0.trans!.d!;
      const nT = Math.floor(L / S0.trans!.s!) + 1;
      const tLen = S0.width! - 2 * cover + 2 * hook(dT);
      push("strips", "الأسس الشريطية", [], [
        { label: "طولي", d: dL, count: S0.long!.n!, len: longLen, how: `الطول ${f(L)} + ${nLaps} تراكب × ${f(lapL(dL))}` },
        { label: "عرضي", d: dT, count: nT, len: tLen, how: `العدد ⌊${f(L)}÷${f(S0.trans!.s!)}⌋+1، الطول ${f(S0.width!)} − 2×${f(cover)} + 2×${f(hook(dT))}` },
      ]);
    }
  }

  /* القواعد المنفصلة */
  if (R.footings?.length) {
    const groups: Group[] = [];
    const miss: string[] = [];
    R.footings.forEach((F, i) => {
      const lbl = F.name?.trim() || `قاعدة ${i + 1}`;
      const ms: string[] = [];
      if (!ok(F.count)) ms.push(`${lbl}: العدد`);
      if (!ok(F.l)) ms.push(`${lbl}: الطول`);
      if (!ok(F.w)) ms.push(`${lbl}: العرض`);
      chkS(F.x, `${lbl} الاتجاه الطويل`, ms);
      chkS(F.y, `${lbl} الاتجاه القصير`, ms);
      if (ms.length) return void miss.push(...ms);
      const nx = bySpacing(F.w!, F.x!.s!);
      const ny = bySpacing(F.l!, F.y!.s!);
      groups.push({ label: `${lbl} طويل`, d: F.x!.d!, count: nx * F.count!, len: F.l! - 2 * cover + 2 * hook(F.x!.d!), how: `(${nx} سيخ × ${F.count} قاعدة)` });
      groups.push({ label: `${lbl} قصير`, d: F.y!.d!, count: ny * F.count!, len: F.w! - 2 * cover + 2 * hook(F.y!.d!), how: `(${ny} سيخ × ${F.count} قاعدة)` });
    });
    if (need("القواعد المنفصلة", miss)) push("footings", "القواعد المنفصلة", [], groups);
  }

  /* شبكة مستطيلة (الحصيرة والسقف) */
  const mesh = (L: number, W: number, layer: { x?: BarS; y?: BarS }, name: string, factor = 1): Group[] => {
    const gs: Group[] = [];
    if (layer.x) {
      const n = Math.ceil(bySpacing(W, layer.x.s!) * factor);
      const raw = L - 2 * cover + 2 * hook(layer.x.d!);
      const lp = laps(raw);
      gs.push({ label: `${name} اتجاه الطول`, d: layer.x.d!, count: n, len: raw + lp * lapL(layer.x.d!), how: `${n} سيخ، الطول ${f(L)} − 2غ + 2خطاف + ${lp} تراكب` });
    }
    if (layer.y) {
      const n = Math.ceil(bySpacing(L, layer.y.s!) * factor);
      const raw = W - 2 * cover + 2 * hook(layer.y.d!);
      const lp = laps(raw);
      gs.push({ label: `${name} اتجاه العرض`, d: layer.y.d!, count: n, len: raw + lp * lapL(layer.y.d!), how: `${n} سيخ، الطول ${f(W)} − 2غ + 2خطاف + ${lp} تراكب` });
    }
    return gs;
  };

  if (R.raft) {
    const A = R.raft;
    const L = A.l ?? m.foundations.raft?.l.v;
    const W = A.w ?? m.foundations.raft?.w.v;
    const miss: string[] = [];
    if (!ok(L)) miss.push("طول الحصيرة");
    if (!ok(W)) miss.push("عرض الحصيرة");
    chkS(A.bottomX, "الشبكة السفلى (طولي)", miss);
    chkS(A.bottomY, "الشبكة السفلى (عرضي)", miss);
    if (A.topX || A.topY) {
      chkS(A.topX, "الشبكة العليا (طولي)", miss);
      chkS(A.topY, "الشبكة العليا (عرضي)", miss);
    }
    if (need("الحصيرة", miss)) push("raft", "الحصيرة", [], [...mesh(L!, W!, { x: A.bottomX, y: A.bottomY }, "سفلي"), ...(A.topX ? mesh(L!, W!, { x: A.topX, y: A.topY }, "علوي") : [])]);
  }

  if (R.slab) {
    const sl = R.slab;
    const miss: string[] = [];
    if (!m.footprint) miss.push("حدود البناء (البصمة) من المخطط");
    chkS(sl.bottomX, "الحديد السفلي (طولي)", miss);
    chkS(sl.bottomY, "الحديد السفلي (عرضي)", miss);
    if (sl.topX || sl.topY) {
      chkS(sl.topX, "الحديد العلوي (طولي)", miss);
      chkS(sl.topY, "الحديد العلوي (عرضي)", miss);
    }
    if (need("السقف", miss)) {
      const P = m.footprint!.polygon;
      const xs = P.map((p) => p.x);
      const ys = P.map((p) => p.y);
      let L = Math.max(...xs) - Math.min(...xs);
      let W = Math.max(...ys) - Math.min(...ys);
      if (W > L) [L, W] = [W, L];
      const slabArea = area(P) - sum(m.slabVoids.map((v) => area(v.polygon)));
      const factor = slabArea / (L * W);
      const floors = m.floor.count.v;
      const gs = [...mesh(L, W, { x: sl.bottomX, y: sl.bottomY }, "سفلي", factor), ...(sl.topX ? mesh(L, W, { x: sl.topX, y: sl.topY }, "علوي", factor) : [])].map((g) => ({
        ...g,
        count: g.count * floors,
        how: `${g.how}${factor < 0.999 ? ` × نسبة المساحة ${f(factor)}` : ""}${floors > 1 ? ` × ${floors} طابق` : ""}`,
      }));
      push("slab", "السقف", [], gs);
    }
  }

  /* الأعمدة */
  if (R.columns?.length) {
    const groups: Group[] = [];
    const miss: string[] = [];
    R.columns.forEach((C, i) => {
      const lbl = C.name?.trim() || `عمود ${i + 1}`;
      const ms: string[] = [];
      if (!ok(C.count)) ms.push(`${lbl}: العدد`);
      if (!ok(C.b) || !ok(C.h)) ms.push(`${lbl}: أبعاد المقطع`);
      if (!ok(C.height)) ms.push(`${lbl}: الارتفاع`);
      chkN(C.long, `${lbl} الطولي`, ms);
      chkS(C.tie, `${lbl} الأتاري`, ms);
      if (ms.length) return void miss.push(...ms);
      const d = C.long!.d!;
      const lenL = C.height! + anch(d) + lapL(d);
      const dt = C.tie!.d!;
      const nt = Math.floor(C.height! / C.tie!.s!) + 1;
      groups.push({ label: `${lbl} طولي`, d, count: C.long!.n! * C.count!, len: lenL, how: `(${C.long!.n} × ${C.count}) الطول ${f(C.height!)} + تثبيت ${f(anch(d))} + تراكب ${f(lapL(d))}` });
      groups.push({ label: `${lbl} أتاري`, d: dt, count: nt * C.count!, len: stirrupLen(C.b! / 100, C.h! / 100, dt), how: `(${nt} × ${C.count}) الطول 2(${f(C.b! / 100)}+${f(C.h! / 100)}−4غ)+2خطاف` });
    });
    if (need("الأعمدة", miss)) push("columns", "الأعمدة", [], groups);
  }

  /* الجسور والجسور الأرضية */
  for (const kind of ["beams", "groundBeams"] as const) {
    const rows = (R.beams ?? []).filter((b) => (b.kind ?? "beams") === kind);
    if (!rows.length) continue;
    const title = kind === "beams" ? "الجسور" : "الجسور الأرضية";
    const groups: Group[] = [];
    const miss: string[] = [];
    rows.forEach((B, i) => {
      const lbl = B.name?.trim() || `جسر ${i + 1}`;
      const ms: string[] = [];
      if (!ok(B.length)) ms.push(`${lbl}: الطول`);
      if (!ok(B.b) || !ok(B.h)) ms.push(`${lbl}: أبعاد المقطع`);
      chkN(B.top, `${lbl} العلوي`, ms);
      chkN(B.bottom, `${lbl} السفلي`, ms);
      chkS(B.tie, `${lbl} الأتاري`, ms);
      if (ms.length) return void miss.push(...ms);
      for (const [nm, bar] of [["علوي", B.top!], ["سفلي", B.bottom!]] as const) {
        const raw = B.length! + 2 * anch(bar.d!);
        const lp = laps(raw);
        groups.push({ label: `${lbl} ${nm}`, d: bar.d!, count: bar.n!, len: raw + lp * lapL(bar.d!), how: `الطول ${f(B.length!)} + 2 تثبيت + ${lp} تراكب` });
      }
      const dt = B.tie!.d!;
      const nt = Math.floor(B.length! / B.tie!.s!) + 1;
      groups.push({ label: `${lbl} أتاري`, d: dt, count: nt, len: stirrupLen(B.b! / 100, B.h! / 100, dt), how: `${nt} أتري، 2(${f(B.b! / 100)}+${f(B.h! / 100)}−4غ)+2خطاف` });
    });
    if (need(title, miss)) push(kind, title, [], groups);
  }

  /* الأعتاب: من فتحات المخطط */
  if (R.lintels) {
    const T = R.lintels;
    const miss: string[] = [];
    chkN(T.long, "حديد العتب", miss);
    if (!openings.length) miss.push("فتحات المخطط");
    if (need("الأعتاب", miss)) {
      const d = T.long!.d!;
      const L = sum(openings.map((o) => o.lintelLength - 2 * cover + 2 * hook(d)));
      push("lintels", "الأعتاب", openings.map((o) => o.no), [{ label: "طولي", d, count: T.long!.n!, len: L, how: `Σ(طول العتب − 2غ + 2خطاف) لـ ${openings.length} فتحة = ${f(L)} م` }]);
    }
  }

  /* الدرج */
  if (R.stairs?.length) {
    const groups: Group[] = [];
    const miss: string[] = [];
    R.stairs.forEach((T, i) => {
      const lbl = T.name?.trim() || `قلبة ${i + 1}`;
      const ms: string[] = [];
      if (!ok(T.count)) ms.push(`${lbl}: عدد القلبات`);
      if (!ok(T.width)) ms.push(`${lbl}: العرض`);
      if (!ok(T.length)) ms.push(`${lbl}: الطول المائل`);
      chkS(T.main, `${lbl} الرئيسي`, ms);
      chkS(T.dist, `${lbl} التوزيع`, ms);
      if (ms.length) return void miss.push(...ms);
      const nm = bySpacing(T.width!, T.main!.s!);
      const nd = bySpacing(T.length!, T.dist!.s!);
      groups.push({ label: `${lbl} رئيسي`, d: T.main!.d!, count: nm * T.count!, len: T.length! + 2 * anch(T.main!.d!), how: `(${nm} × ${T.count}) الطول ${f(T.length!)} + 2 تثبيت` });
      groups.push({ label: `${lbl} توزيع`, d: T.dist!.d!, count: nd * T.count!, len: T.width! - 2 * cover + 2 * hook(T.dist!.d!), how: `(${nd} × ${T.count}) الطول ${f(T.width!)} − 2غ + 2خطاف` });
    });
    if (need("الدرج", miss)) push("stairs", "الدرج", [], groups);
  }

  return out;
}
