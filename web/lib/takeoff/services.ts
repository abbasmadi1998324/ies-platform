import { add, fmt, material, sum, type Ctx } from "./core";
import { labelOf, options, type TakeoffInput } from "./input";
import { spaceFixture, type SpaceType } from "./library";
import type { Model } from "./engine";
import { units, type DerivedValue, type GroupKey, type MaterialLine, type SpaceBreakdown } from "./types";

/**
 * مسار «حصر كميات بمخططات محدودة»: استنتاج الكهرباء والصحيات من فضاءات المخطط المعماري.
 *
 * المستخدم لا يُدخل نقاطاً أو أطوال أنابيب. لكل فضاء (نوعه وطوله وعرضه وطابقه) تُقرأ متطلباته من
 * مكتبة البيانات الهندسية (library.ts — قابلة للتعديل من الإدارة)، ثم تُجمع النقاط والدوائر والأحمال
 * والأطوال حسب الطوابق ومسافاتها. كل النتائج «تقديرية» ولا تُعد تفاصيل تنفيذية.
 */

/* ───────────── هندسة الفضاءات ───────────── */

export type SpaceGeo = {
  id: string;
  floorIdx: number;
  floorName: string;
  floorArea: number;
  clear: number;
  type: SpaceType;
  name: string;
  /** لفضاء واحد */
  area: number;
  perim: number;
  /** عدد الفضاءات المتطابقة */
  n: number;
};

export function spaceGeometry(d: TakeoffInput, floors: { name: string; area: number; clear: number }[]): SpaceGeo[] {
  const idx = new Map(d.floors.map((f, i) => [f.id, i]));
  return d.spaces
    .filter((s) => s.length && s.width && idx.has(s.floorId))
    .map((s) => {
      const i = idx.get(s.floorId)!;
      const f = floors[i];
      return {
        id: s.id,
        floorIdx: i,
        floorName: f.name,
        floorArea: f.area,
        clear: f.clear,
        type: s.type,
        name: s.name || labelOf(options.spaceType, s.type),
        area: s.length! * s.width!,
        perim: 2 * (s.length! + s.width!),
        n: s.count,
      };
    });
}

/* ───────────── تحليل كل فضاء ───────────── */

type Appl = { key: string; name: string; watts: number; qty: number; outlet: number };

type Analysis = SpaceBreakdown & {
  geo: SpaceGeo;
  /** وحدات الإنارة لكل نوع (لفضاء واحد) */
  fixtures: Record<string, number>;
  lightW: number;
  appls: Appl[];
  hot: boolean;
};

function applianceList(ctx: Ctx, type: SpaceType, hasShower: boolean): Appl[] {
  const { R } = ctx;
  return R.rates
    .filter((r) => r.key.startsWith(`appl.${type}.`))
    .map((r) => ({ key: r.key, name: r.name, watts: R.p(r.key, "watts"), qty: R.p(r.key, "qty"), outlet: R.p(r.key, "outlet") }))
    .filter((a) => a.qty > 0 && (a.key !== "appl.bathroom.heater" || hasShower));
}

export function analyzeSpaces(ctx: Ctx, m: Model): Analysis[] {
  const { R } = ctx;
  const mf = R.p("light.calc", "mf");
  const uf = R.p("light.calc", "uf");
  const perSwitch = R.p("light.calc", "points_per_switch");
  const acUnit = R.p("elec.ac", "unit_w");

  return m.spaces.map((g) => {
    const key = `space.${g.type}`;
    const P = (k: string) => R.opt(key, k) ?? 0;
    // الإنارة: اللومن المطلوب من المساحة ومستوى الإنارة
    const fx = spaceFixture[g.type];
    const lux = P("lux");
    const need = (g.area * lux) / (mf * uf);
    const main = Math.min(P("main_fixtures"), lux > 0 ? 10 : 0);
    const rest = Math.max(0, need - main * R.p("light.pendant", "lumens"));
    const units_ = lux > 0 ? Math.max(main ? 0 : 1, Math.ceil(rest / R.p(`light.${fx}`, "lumens") - 1e-9)) : 0;
    const fixtures: Record<string, number> = {};
    if (main) fixtures.pendant = main;
    if (units_) fixtures[fx] = units_;
    const lighting = main + units_;
    const lightW = sum(Object.entries(fixtures).map(([k, c]) => c * R.p(`light.${k}`, "watts")));
    const switches = lighting ? Math.max(P("switches_min"), Math.ceil(lighting / perSwitch)) : 0;

    // الصحيات
    const showerMin = R.opt(key, "shower_min_m2");
    const shower = showerMin !== undefined && g.area < showerMin ? 0 : P("shower");

    // البرايز والأجهزة
    const appls = applianceList(ctx, g.type, shower > 0);
    let sockets = Math.max(P("sockets_min"), Math.ceil(g.perim * P("sockets_per_m") - 1e-9));
    let power = 0;
    let fixed = 0;
    for (const a of appls) {
      if (a.outlet >= 2) power += a.qty;
      else if (a.outlet >= 1) sockets += a.qty;
      else fixed += a.qty;
    }
    const acW = P("ac_w_per_m2");
    const ac = acW > 0 ? Math.ceil((g.area * acW) / acUnit - 1e-9) : 0;

    const plumb = { wc: P("wc"), basin: P("basin"), shower, sink: P("sink"), washer: P("washer"), floorDrain: P("floor_drain"), hose: P("hose") };
    const hot = (["basin", "shower", "sink"] as const).some((k) => plumb[k] > 0 && R.p(`fix.${k}`, "hot") > 0);

    return {
      id: g.id,
      floor: g.floorName,
      type: labelOf(options.spaceType, g.type),
      name: g.name,
      count: g.n,
      area: Math.round(g.area * 100) / 100,
      lighting,
      fixture: Object.keys(fixtures)
        .map((k) => R.rate(`light.${k}`).name.replace("وحدة إنارة: ", ""))
        .join(" + "),
      switches,
      sockets,
      power,
      fixed,
      tv: P("tv"),
      data: P("data"),
      cameras: P("cameras"),
      ac,
      ...plumb,
      appliances: appls.map((a) => (a.qty > 1 ? `${a.name} ×${a.qty}` : a.name)),
      geo: g,
      fixtures,
      lightW,
      appls,
      hot,
    };
  });
}

/** نتيجة التحليل للعرض (بدون الحقول الداخلية) */
export const breakdownOf = (a: Analysis[]): SpaceBreakdown[] =>
  a.map((x) => {
    const out: Partial<Analysis> = { ...x };
    for (const k of ["geo", "fixtures", "lightW", "appls", "hot"] as const) delete out[k];
    return out as SpaceBreakdown;
  });

/* ───────────── الكهرباء ───────────── */

const STD_BREAKERS = [32, 40, 50, 63, 80, 100, 125, 160, 200, 250]; // السلسلة القياسية للقواطع (IEC)

export function electricalFromSpaces(ctx: Ctx, m: Model, A: Analysis[]): DerivedValue[] {
  const { d, R } = ctx;
  const g: GroupKey = "electrical";
  const C = "elec.circuits";
  const K = "elec.cables";
  const L = "elec.layout";
  const est = "estimated" as const;
  const cond = R.p(K, "conductors");
  const tot = (f: (a: Analysis) => number) => sum(A.map((a) => f(a) * a.count));
  const homeRun = (a: Analysis) => R.p(L, "home_run_factor") * Math.sqrt(a.geo.floorArea);
  const cabinet = (a: Analysis) => R.p(L, "tv_cabinet_factor") * Math.sqrt(a.geo.floorArea);
  const drop = (a: Analysis, h: number) => Math.max(0, a.geo.clear - h);

  // الدوائر لكل طابق
  const floors = m.floors.map((f, i) => {
    const on = A.filter((a) => a.geo.floorIdx === i);
    const lp = sum(on.map((a) => a.lighting * a.count));
    const sk = sum(on.map((a) => a.sockets * a.count));
    const pw = sum(on.map((a) => a.power * a.count));
    const ac = sum(on.map((a) => a.ac * a.count));
    const lc = lp ? Math.ceil(lp / R.p(C, "lights_per_circuit")) : 0;
    const sc = sk ? Math.ceil(sk / R.p(C, "sockets_per_circuit")) : 0;
    const hr = R.p(L, "home_run_factor") * Math.sqrt(f.area);
    return { name: f.name, lp, sk, pw, ac, lc, sc, circuits: lc + sc + pw + ac, hr };
  });

  // أطوال الأنابيب (لكل فضاء × العدد) + المسارات من اللوحة لكل دائرة
  const lightRun =
    tot((a) => (a.lighting ? a.lighting * Math.sqrt(a.geo.area / a.lighting) + a.switches * drop(a, R.p(L, "switch_h")) + a.fixed * (a.geo.perim / 2) : 0)) +
    sum(floors.map((f) => f.lc * f.hr));
  const sockRun = tot((a) => (a.sockets ? a.geo.perim + a.sockets * drop(a, R.p(L, "socket_h")) : 0)) + sum(floors.map((f) => f.sc * f.hr));
  const powerRun = tot((a) => a.power * (homeRun(a) + a.geo.perim / 2 + drop(a, R.p(L, "socket_h"))));
  const acRun = tot((a) => a.ac * (homeRun(a) + a.geo.perim / 2 + R.p(L, "ac_h")));
  const tvRun = tot((a) => a.tv * (cabinet(a) + drop(a, R.p(L, "socket_h"))));
  const dataRun = tot((a) => a.data * (cabinet(a) + drop(a, R.p(L, "socket_h"))));
  const camRun = tot((a) => a.cameras * (cabinet(a) + R.p(L, "camera_run_m")));

  const W = R.waste(L);
  const WK = R.waste(K);
  const wire = (mm: number, len: number): MaterialLine => material(`wire_${String(mm).replace(".", "_")}`, `سلك ${mm} ملم²`, units.m, len * cond, WK, est);
  const conduit = (mm: number, len: number) => material(`conduit_${mm}`, `أنبوب كهربائي ${mm} ملم`, units.m, len, W, est);
  const common = ["مستنتجة من نوع كل فضاء وأبعاده ومكتبة البيانات الهندسية — ليست تفاصيل تنفيذية وتحتاج مخططاً كهربائياً معتمداً."];
  const nLight = tot((a) => a.lighting);
  const nSock = tot((a) => a.sockets);
  const nPower = tot((a) => a.power);
  const nFixed = tot((a) => a.fixed);
  const nAc = tot((a) => a.ac);
  const nTv = tot((a) => a.tv);
  const nData = tot((a) => a.data);
  const nCam = tot((a) => a.cameras);
  const fixtureKeys = [...new Set(A.flatMap((a) => Object.keys(a.fixtures)))];

  add(ctx, {
    id: "electrical.lighting",
    group: g,
    title: "نقاط الإنارة",
    unit: units.point,
    q: { v: nLight, b: est },
    method: `لكل فضاء: المساحة × مستوى الإنارة ÷ (تدفق الوحدة × ${fmt(R.p("light.calc", "mf"))} × ${fmt(R.p("light.calc", "uf"))})؛ المفاتيح = النقاط ÷ ${fmt(R.p("light.calc", "points_per_switch"))} (بحد أدنى للفضاء)؛ الأنابيب بتباعد √(المساحة ÷ النقاط) + نزلات المفاتيح + ${floors.reduce((s, f) => s + f.lc, 0)} دائرة من اللوحة.`,
    rates: ["light.calc", ...fixtureKeys.map((k) => `light.${k}`), C, L, K],
    assumptions: common,
    materials: [
      ...fixtureKeys.map((k) => material(`light_${k}`, R.rate(`light.${k}`).name.replace("وحدة إنارة: ", ""), units.piece, tot((a) => a.fixtures[k] ?? 0), 0, est)),
      material("switches", "مفاتيح إنارة", units.piece, tot((a) => a.switches), 0, est),
      material("elec_box", "علب كهربائية", units.piece, nLight + tot((a) => a.switches), 0, est),
      conduit(20, lightRun),
      wire(R.p(K, "light_mm2"), lightRun),
    ],
  });
  add(ctx, {
    id: "electrical.sockets",
    group: g,
    title: "برايز اعتيادية",
    unit: units.point,
    q: { v: nSock, b: est },
    method: `لكل فضاء: المحيط × البرايز لكل متر (بحد أدنى) + برايز أجهزة المطبخ؛ الأنبوب على محيط الفضاء + النزلات + ${floors.reduce((s, f) => s + f.sc, 0)} دائرة من اللوحة.`,
    rates: [C, L, K],
    assumptions: common,
    materials: [material("socket_normal", "بريزة اعتيادية", units.piece, nSock, 0, est), material("elec_box", "علب كهربائية", units.piece, nSock, 0, est), conduit(20, sockRun), wire(R.p(K, "socket_mm2"), sockRun)],
  });
  add(ctx, {
    id: "electrical.power",
    group: g,
    title: "برايز صاروخية (دائرة مستقلة لكل منها)",
    unit: units.point,
    q: { v: nPower, b: est },
    method: "من مكتبة الأجهزة: الفرن، الغسالات، سخانات الماء... لكل جهاز دائرة مستقلة من اللوحة.",
    rates: [C, L, K],
    assumptions: [...common, "سخان الماء الكهربائي مفترض لكل حمام فيه شاور. إن كان السخان غازياً أو شمسياً تقل البرايز الصاروخية."],
    materials: [material("socket_power", "بريزة صاروخية", units.piece, nPower, 0, est), conduit(25, powerRun), wire(R.p(K, "power_mm2"), powerRun)],
  });
  add(ctx, {
    id: "electrical.fixed",
    group: g,
    title: "نقاط تغذية ثابتة (ساحبات الهواء)",
    unit: units.point,
    q: { v: nFixed, b: est },
    method: "من مكتبة الأجهزة: الأجهزة الموصولة مباشرة دون بريزة، على دائرة الإنارة.",
    rates: [C, L],
    materials: [material("elec_box", "علب كهربائية", units.piece, nFixed, 0, est)],
  });
  add(ctx, {
    id: "electrical.ac",
    group: g,
    title: "نقاط التكييف",
    unit: units.point,
    q: { v: nAc, b: est },
    method: `لكل فضاء مكيّف: المساحة × حمل التبريد لنوعه ÷ سعة الوحدة ${fmt(R.p("elec.ac", "unit_w") / 1000, 1)} ك.واط (تقريب للأعلى)؛ دائرة مستقلة لكل وحدة.`,
    rates: ["elec.ac", C, L, K],
    assumptions: [...common, "الممرات والمطابخ والحمامات غير مكيّفة افتراضياً (قابل للتعديل من مكتبة الفضاءات)."],
    materials: [conduit(25, acRun), wire(R.p(K, "ac_mm2"), acRun)],
  });
  add(ctx, {
    id: "electrical.tv",
    group: g,
    title: "نقاط التلفزيون",
    unit: units.point,
    q: { v: nTv, b: est },
    method: "حسب نوع الفضاء؛ المسار من كابينة الاتصالات قرب اللوحة.",
    rates: [L],
    materials: [conduit(20, tvRun), material("coax", "كيبل تلفزيون (كواكسيال)", units.m, tvRun, WK, est)],
  });
  add(ctx, {
    id: "electrical.data",
    group: g,
    title: "نقاط الإنترنت",
    unit: units.point,
    q: { v: nData, b: est },
    method: "حسب نوع الفضاء؛ المسار من كابينة الاتصالات قرب اللوحة.",
    rates: [L],
    materials: [conduit(20, dataRun), material("utp", "كيبل شبكة (UTP)", units.m, dataRun + camRun, WK, est)],
  });
  add(ctx, {
    id: "electrical.cameras",
    group: g,
    title: "نقاط كاميرات المراقبة",
    unit: units.point,
    q: { v: nCam, b: est },
    method: "للفضاءات الخارجية والكراج حسب المكتبة؛ كيبل الشبكة محسوب مع نقاط الإنترنت.",
    rates: [L],
    assumptions: ["عدد الكاميرات ومواقعها يحددها المالك أو مصمم الأنظمة الأمنية."],
    materials: [conduit(20, camRun)],
  });

  // الأحمال والقاطع الرئيسي والكيبل
  const applW = tot((a) => sum(a.appls.map((x) => x.watts * x.qty)));
  const applSockets = tot((a) => sum(a.appls.filter((x) => x.outlet === 1).map((x) => x.qty)));
  const lightW = tot((a) => a.lightW);
  const socketW = Math.max(0, nSock - applSockets) * R.p(C, "socket_w");
  const acW = nAc * R.p("elec.ac", "input_w");
  const pumpW = d.plumbing.pump && d.groups.includes("plumbing") ? R.p("plumb.water", "pump_w") : 0;
  const connected = lightW + socketW + applW + acW + pumpW;
  const demand = connected * R.p(C, "diversity");
  const current = demand / (R.p(C, "voltage") * R.p(C, "pf"));
  const main = STD_BREAKERS.find((b) => b >= current * 1.25) ?? null;
  const caps: [number, number][] = [10, 16, 25, 35, 50].map((mm) => [mm, R.p(K, `cap_${mm}`)]);
  const cable = main ? (caps.find(([, cap]) => cap >= main)?.[0] ?? null) : null;

  const panels = m.floors.length;
  const ways = floors.map((f) => Math.max(R.p(C, "ways_min"), Math.ceil((f.circuits * (1 + R.p(C, "spare_pct") / 100)) / R.p(C, "ways_step")) * R.p(C, "ways_step")));
  const waysGroups = new Map<number, number>();
  ways.forEach((w) => waysGroups.set(w, (waysGroups.get(w) ?? 0) + 1));
  const sumF = (k: "lc" | "sc" | "pw" | "ac") => sum(floors.map((f) => f[k]));
  add(ctx, {
    id: "electrical.panels",
    group: g,
    title: "اللوحات والقواطع",
    unit: units.count,
    q: { v: panels, b: "derived" },
    method: `لوحة لكل طابق؛ الدوائر: إنارة ${sumF("lc")}، برايز ${sumF("sc")}، صاروخية ${sumF("pw")}، تكييف ${sumF("ac")}؛ سعة اللوحة بإضافة ${fmt(R.p(C, "spare_pct"))}% احتياط.`,
    rates: [C],
    assumptions: ["توزيع الدوائر على اللوحات وأحمالها النهائية يحددها المخطط الكهربائي المعتمد."],
    materials: [
      ...[...waysGroups].map(([w, c]) => material(`panel_${w}`, `لوحة توزيع ${w} خط`, units.piece, c, 0, est)),
      material(`breaker_${R.p(C, "breaker_light")}`, `قاطع ${R.p(C, "breaker_light")} أمبير (إنارة)`, units.piece, sumF("lc"), 0, est),
      material(`breaker_${R.p(C, "breaker_socket")}`, `قاطع ${R.p(C, "breaker_socket")} أمبير (برايز)`, units.piece, sumF("sc"), 0, est),
      material(`breaker_${R.p(C, "breaker_power")}_p`, `قاطع ${R.p(C, "breaker_power")} أمبير (برايز صاروخية)`, units.piece, sumF("pw"), 0, est),
      material(`breaker_${R.p(C, "breaker_ac")}_ac`, `قاطع ${R.p(C, "breaker_ac")} أمبير (تكييف)`, units.piece, sumF("ac"), 0, est),
      ...(main ? [material(`breaker_main_${main}`, `قاطع رئيسي ${main} أمبير`, units.piece, 1, 0, est)] : []),
      ...(panels > 1 ? [material("breaker_sub", "قاطع رئيسي للوحة فرعية", units.piece, panels - 1, 0, est)] : []),
      material("rcd", "قاطع تسرب أرضي (RCD)", units.piece, panels * R.p(C, "rcd_per_panel"), 0, est),
    ],
  });

  const heights = m.floors.map((f) => f.height);
  const feederLen = sum(heights.slice(0, -1).map((_, i) => sum(heights.slice(0, i + 1)) + R.p(K, "feeder_extra_m")));
  add(ctx, {
    id: "electrical.main_cable",
    group: g,
    title: "الكيبل الرئيسي ومغذيات اللوحات",
    unit: units.m,
    q: { v: R.p(K, "main_cable_m") + feederLen, b: est },
    method: `الحمل المركب ${fmt(connected / 1000, 1)} ك.واط × التباين ${fmt(R.p(C, "diversity"))} = ${fmt(demand / 1000, 1)} ك.واط ⇐ ${fmt(current, 0)} أمبير؛ القاطع الرئيسي ${main ?? "—"} أمبير؛ ${cable ? `الكيبل ${cable} ملم²` : "الكيبل يحتاج تصميماً"}؛ المغذيات = ارتفاعات الطوابق + ${fmt(R.p(K, "feeder_extra_m"))} م لكل لوحة فرعية.`,
    rates: [C, K, "elec.ac", ...(pumpW ? ["plumb.water"] : [])],
    assumptions: [
      "تغذية أحادية الطور. طول الكيبل الرئيسي يعتمد على موقع المقياس واللوحة الرئيسية.",
      ...(main === null || cable === null ? ["الحمل المحسوب كبير على تغذية أحادية الطور — يُنصح بتغذية ثلاثية الأطوار وتصميم كهربائي."] : []),
    ],
    materials: [
      cable
        ? material(`cable_main_${cable}`, `كيبل رئيسي ${cable} ملم² (طور + نول + أرضي)`, units.m, R.p(K, "main_cable_m"), WK, est)
        : material("cable_main_design", "كيبل رئيسي — المقطع يحدده التصميم (تغذية ثلاثية الأطوار)", units.m, R.p(K, "main_cable_m"), WK, est),
      ...(feederLen ? [material(`cable_feeder_${R.p(K, "feeder_mm2")}`, `كيبل مغذي ${R.p(K, "feeder_mm2")} ملم² للوحات الفرعية`, units.m, feederLen, WK, est)] : []),
    ],
  });

  ctx.missing.add("مخطط كهربائي أو موقع المقياس واللوحة الرئيسية — لتحويل الكهرباء المستنتجة إلى كميات تنفيذية.");
  ctx.missing.add("الأجهزة الفعلية وأحمالها (نوع الطباخ والسخانات والتكييف) — تغيّر البرايز الصاروخية والقاطع الرئيسي.");

  return [
    { key: "elec_load", label: "الحمل الكهربائي المركب (تقديري)", unit: units.kw, value: connected / 1000, basis: est },
    { key: "elec_current", label: "التيار التصميمي بعد معامل التباين", unit: units.amp, value: current, basis: est },
    ...(main ? [{ key: "elec_main", label: "القاطع الرئيسي المقترح", unit: units.amp, value: main, basis: est }] : []),
    ...(cable ? [{ key: "elec_cable", label: "مقطع الكيبل الرئيسي المقترح", unit: units.mm2, value: cable, basis: est }] : []),
  ];
}

/* ───────────── الصحيات ───────────── */

export function plumbingFromSpaces(ctx: Ctx, m: Model, A: Analysis[]): DerivedValue[] {
  const { d, R } = ctx;
  const g: GroupKey = "plumbing";
  const S = "pipe.supply";
  const D = "pipe.drain";
  const WTR = "plumb.water";
  const est = "estimated" as const;
  const tot = (f: (a: Analysis) => number) => sum(A.map((a) => f(a) * a.count));
  const FX = ["wc", "basin", "shower", "sink", "washer", "floor_drain", "hose"] as const;
  const field = { wc: "wc", basin: "basin", shower: "shower", sink: "sink", washer: "washer", floor_drain: "floorDrain", hose: "hose" } as const;
  const cnt = (a: Analysis, k: (typeof FX)[number]) => a[field[k]];
  const fp = (k: string, prm: string) => R.p(`fix.${k}`, prm);
  const common = ["مستنتجة من نوع كل فضاء وأبعاده ومكتبة التجهيزات الصحية — ليست تفاصيل تنفيذية وتحتاج مخططاً صحياً معتمداً."];
  const wet = A.filter((a) => FX.some((k) => cnt(a, k) > 0));
  const dist = (a: Analysis) => R.p(S, "dist_factor") * Math.sqrt(a.geo.floorArea);

  // التجهيزات
  const totals = Object.fromEntries(FX.map((k) => [k, tot((a) => cnt(a, k))])) as Record<(typeof FX)[number], number>;
  const fixtureItem = (k: (typeof FX)[number], title: string) =>
    add(ctx, {
      id: `plumbing.${k}`,
      group: g,
      title,
      unit: units.count,
      q: { v: totals[k], b: est },
      method: `مستنتج من الفضاءات: ${wet
        .filter((a) => cnt(a, k) > 0)
        .map((a) => `${a.name}${a.count > 1 ? ` ×${a.count}` : ""}`)
        .join("، ")}`,
      rates: [`fix.${k}`, ...new Set(wet.filter((a) => cnt(a, k) > 0).map((a) => `space.${a.geo.type}`))],
      assumptions: k === "shower" ? ["الحمام الأصغر من الحد الأدنى في المكتبة يُعد مرافق بدون شاور."] : [],
    });
  fixtureItem("wc", "مراحيض (مع خزان طرد)");
  fixtureItem("basin", "مغاسل");
  fixtureItem("shower", "شاورات");
  fixtureItem("sink", "مغاسل مطبخ");
  fixtureItem("washer", "نقاط غسالة");
  fixtureItem("hose", "حنفيات خدمة");

  const mixers = (["basin", "shower", "sink"] as const).filter((k) => fp(k, "hot") > 0);
  const mixerNames = { basin: "خلاط مغسلة", shower: "خلاط شاور", sink: "خلاط مطبخ" } as const;
  add(ctx, {
    id: "plumbing.mixers",
    group: g,
    title: "الخلاطات",
    unit: units.count,
    q: { v: sum(mixers.map((k) => totals[k])), b: est },
    method: "خلاط لكل تجهيز فيه ماء حار.",
    rates: mixers.map((k) => `fix.${k}`),
    materials: mixers.map((k) => material(`mixer_${k}`, mixerNames[k], units.piece, totals[k], 0, est)),
  });

  // التغذية
  const supplyFx = FX.filter((k) => fp(k, "supply") > 0);
  const hotFx = FX.filter((k) => fp(k, "hot") > 0);
  const coldPts = sum(supplyFx.map((k) => totals[k]));
  const hotPts = sum(hotFx.map((k) => totals[k]));
  const branch = sum(supplyFx.map((k) => totals[k] * fp(k, "supply_m"))) + sum(hotFx.map((k) => totals[k] * fp(k, "supply_m")));
  const supplyWet = wet.filter((a) => supplyFx.some((k) => cnt(a, k) > 0));
  const distLen = tot((a) => (supplyWet.includes(a) ? dist(a) * (a.hot ? 2 : 1) : 0));
  const hasDepth = !!d.project.depth;
  const mainLine = (hasDepth ? d.project.depth! : Math.sqrt(m.ground.v)) + R.p(S, "main_extra_m");
  const riser = m.heights.v + R.p(S, "riser_extra_m");
  const fittings = sum(supplyFx.map((k) => totals[k] * fp(k, "fittings"))) + (distLen + riser + mainLine) * R.p(S, "fittings_per_m");
  add(ctx, {
    id: "plumbing.supply",
    group: g,
    title: "تمديدات الماء (بارد وحار)",
    unit: units.point,
    q: { v: coldPts + hotPts, b: est },
    method: `نقاط بارد ${coldPts} + حار ${hotPts}؛ الفروع ${R.p(S, "branch_mm")} ملم = Σ طول فرع كل تجهيز؛ التوزيع ${R.p(S, "dist_mm")} ملم = ${fmt(R.p(S, "dist_factor"))} × √مساحة الطابق لكل فضاء رطب (×2 للحار)؛ الصاعد والخط الرئيسي ${R.p(S, "main_mm")} ملم = الارتفاعات + ${fmt(R.p(S, "riser_extra_m"))} م، و${hasDepth ? "عمق الأرض" : "√مساحة الأرضي"} + ${fmt(R.p(S, "main_extra_m"))} م.`,
    rates: [S, ...supplyFx.map((k) => `fix.${k}`)],
    assumptions: [...common, "التغذية من خزان علوي بصاعد واحد. موقع الخزان والسخانات يغيّر الأطوال."],
    materials: [
      material(`ppr_${R.p(S, "branch_mm")}`, `أنابيب PPR ${R.p(S, "branch_mm")} ملم (فروع)`, units.m, branch, R.waste(S), est),
      material(`ppr_${R.p(S, "dist_mm")}`, `أنابيب PPR ${R.p(S, "dist_mm")} ملم (توزيع)`, units.m, distLen, R.waste(S), est),
      material(`ppr_${R.p(S, "main_mm")}`, `أنابيب PPR ${R.p(S, "main_mm")} ملم (صاعد وخط رئيسي)`, units.m, riser + mainLine, R.waste(S), est),
      material("ppr_fittings", "وصلات تغذية (أكواع، تيهات، مقابس)", units.piece, fittings, 5, est),
      material("valves", "صمامات قطع", units.piece, supplyWet.reduce((s, a) => s + a.count, 0) * R.p(S, "valves_per_space"), 0, est),
    ],
  });

  // الصرف
  const drainFx = FX.filter((k) => fp(k, "drain_mm") > 0);
  const byDia = new Map<number, number>();
  for (const k of drainFx) byDia.set(fp(k, "drain_mm"), (byDia.get(fp(k, "drain_mm")) ?? 0) + totals[k] * fp(k, "drain_m"));
  const dfu = sum(drainFx.map((k) => totals[k] * fp(k, "dfu")));
  const upper = m.floors.map((_, i) => (i === 0 ? 0 : sum(wet.filter((a) => a.geo.floorIdx === i).map((a) => a.count))));
  const stacks = Math.max(0, ...upper);
  const stackLen = stacks * (m.heights.v + R.p(D, "vent_m"));
  const groundWet = wet.filter((a) => a.geo.floorIdx === 0).reduce((s, a) => s + a.count, 0);
  const collector = (groundWet + stacks) * R.p(S, "dist_factor") * Math.sqrt(m.ground.v);
  const drainMain = (hasDepth ? d.project.depth! : Math.sqrt(m.ground.v)) + R.p(D, "main_extra_m");
  const mainDia = dfu > R.p(D, "dfu_large") ? R.p(D, "main_large_mm") : R.p(D, "main_small_mm");
  const stackDia = R.p(D, "stack_mm");
  for (const [dia, len] of [
    [stackDia, stackLen + collector],
    [mainDia, drainMain],
  ] as const)
    byDia.set(dia, (byDia.get(dia) ?? 0) + len);
  const drainPts = sum(drainFx.map((k) => totals[k]));
  add(ctx, {
    id: "plumbing.drain",
    group: g,
    title: "الصرف الصحي والمجاري",
    unit: units.point,
    q: { v: drainPts, b: est },
    method: `فروع كل تجهيز بقطره؛ ${stacks} نازل × (الارتفاعات + ${fmt(R.p(D, "vent_m"))} م تهوية)؛ خطوط تجميع أرضية لكل فضاء رطب؛ الخط الرئيسي ${mainDia} ملم (وحدات الصرف ${fmt(dfu, 0)}) = ${hasDepth ? "عمق الأرض" : "√مساحة الأرضي"} + ${fmt(R.p(D, "main_extra_m"))} م.`,
    rates: [D, S, ...drainFx.map((k) => `fix.${k}`)],
    assumptions: [...common, hasDepth ? "الخط الرئيسي بطول عمق الأرض + إضافة للربط." : "الخط الرئيسي مقدّر من مساحة الأرضي لعدم إدخال عمق الأرض."],
    materials: [
      ...[...byDia]
        .sort(([a], [b]) => a - b)
        .map(([dia, len]) => material(`pvc_${dia}`, `أنابيب PVC ${dia} ملم`, units.m, len, R.waste(D), est)),
      material("drain_fittings", "وصلات صرف (أكواع، تيهات، سيفونات)", units.piece, drainPts * R.p(D, "fittings_per_point"), 5, est),
      material("floor_drains", "مصارف أرضية (فلورات)", units.piece, totals.floor_drain, 0, est),
      material("manholes", "مناهل تفتيش", units.count, Math.ceil(drainMain / R.p(D, "manhole_spacing_m")) + 1 + Math.max(0, stacks - 1), 0, est),
    ],
  });

  // الخزانات والسخانات والمضخة
  const bedrooms = tot((a) => (a.geo.type === "bedroom" ? 1 : 0));
  const persons = Math.max(R.p(WTR, "min_persons"), bedrooms * (R.opt("space.bedroom", "persons") ?? 0));
  const volume = persons * R.p(WTR, "liters_per_person") * R.p(WTR, "storage_days");
  const p = d.plumbing;
  if (p.roofTank) {
    const tanks = Math.ceil(volume / R.p(WTR, "tank_l") - 1e-9);
    add(ctx, {
      id: "plumbing.tanks",
      group: g,
      title: "خزانات ماء علوية (تانكي)",
      unit: units.count,
      q: { v: tanks, b: est },
      method: `${persons} ساكن (${bedrooms} غرفة نوم) × ${fmt(R.p(WTR, "liters_per_person"))} لتر × ${fmt(R.p(WTR, "storage_days"))} يوم = ${fmt(volume, 0)} لتر ÷ ${fmt(R.p(WTR, "tank_l"))} لتر للخزان.`,
      rates: [WTR, "space.bedroom"],
      materials: [material(`tank_${R.p(WTR, "tank_l")}`, `خزان ماء ${R.p(WTR, "tank_l")} لتر`, units.piece, tanks, 0, est)],
    });
  }
  const heaters = tot((a) => sum(a.appls.filter((x) => x.key.endsWith(".heater")).map((x) => x.qty)));
  add(ctx, {
    id: "plumbing.geysers",
    group: g,
    title: "سخانات الماء (گيزر)",
    unit: units.count,
    q: { v: heaters, b: est },
    method: "سخان لكل حمام فيه شاور (ولكل مطبخ إن فُعّل في مكتبة الأجهزة).",
    rates: [WTR, "appl.bathroom.heater"],
    assumptions: ["نوع السخان (كهربائي، غازي، شمسي) يحدده المالك؛ المفترض كهربائي."],
    materials: [material(`heater_${R.p(WTR, "heater_l")}`, `سخان ماء ${R.p(WTR, "heater_l")} لتر`, units.piece, heaters, 0, est)],
  });
  if (p.pump)
    add(ctx, {
      id: "plumbing.pump",
      group: g,
      title: "مضخة ماء",
      unit: units.count,
      q: { v: 1, b: "measured" },
      method: `مختارة من المستخدم؛ القدرة المفترضة ${fmt(R.p(WTR, "pump_w") / 1000, 2)} ك.واط.`,
      rates: [WTR],
    });
  if (p.drainage === "septic") {
    add(ctx, {
      id: "plumbing.septic",
      group: g,
      title: "خزان تحليل (سبتك تانك)",
      unit: units.count,
      q: { v: 1, b: est },
      method: "خزان واحد",
      assumptions: [`أبعاد الخزان تحتاج تصميماً حسب عدد الساكنين (${persons}) ونفاذية التربة.`],
    });
  } else if (p.drainage === "unknown") ctx.missing.add("طريقة تصريف المجاري (شبكة عامة أو بئر).");

  ctx.missing.add("مخطط صحي أو موقع الخزان والسخانات ومسار خط الماء والمجاري — لتحويل الصحيات المستنتجة إلى كميات تنفيذية.");

  return [
    { key: "persons", label: "عدد الساكنين المفترض", unit: units.count, value: persons, basis: est },
    { key: "dfu", label: "وحدات الصرف الكلية (DFU)", unit: units.count, value: dfu, basis: est },
  ];
}

/** بيانات الحمامات الفعلية من الفضاءات (لتكسية الجدران والعزل) */
export function wetAverages(spaces: SpaceGeo[]) {
  const baths = spaces.filter((s) => s.type === "bathroom");
  const n = sum(baths.map((s) => s.n));
  if (!n) return null;
  return { perimeter: sum(baths.map((s) => s.perim * s.n)) / n, floor: sum(baths.map((s) => s.area * s.n)) / n };
}
