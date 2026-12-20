/**
 * نموذج بيانات «حساب الكميات من المخطط» — المدخلات والمخرجات.
 *
 * كل قيمة مدخلة تحمل مصدرها، وكل نتيجة ترث المصدر الأضعف بين مدخلاتها:
 *   user        ⇐ أدخلها المستخدم أو أكدها           (الأقوى)
 *   plan-table  ⇐ من جدول في المخطط (جدول أبواب، جدول تسليح)
 *   plan        ⇐ مستخرجة من رسم المخطط (مع درجة ثقة)
 *   default     ⇐ قيمة افتراضية من الإعدادات            (الأضعف)
 * المعاملات الثابتة للمواد (أبعاد الطابوقة، الخلطات...) لا تُضعف المصدر؛ تظهر في صفحة «المعاملات المستعملة».
 * كل الأطوال بالمتر بعد المعايرة.
 */

export type Src = "user" | "plan-table" | "plan" | "default";
export const srcOrder: Src[] = ["user", "plan-table", "plan", "default"];
export const srcLabels: Record<Src, string> = {
  user: "أدخلها المستخدم",
  "plan-table": "من جدول في المخطط",
  plan: "مستخرجة من المخطط",
  default: "قيمة افتراضية",
};

/** قيمة مع مصدرها؛ conf ∈ [0,1] للقيم المستخرجة تلقائياً فقط */
export type V<T = number> = { v: T; src: Src; conf?: number | null };
export type Pt = { x: number; y: number };

export type WallKind = "external" | "internal";
export type Masonry = "brick" | "block";

export type QWall = {
  id: string;
  /** محور الجدار */
  a: Pt;
  b: Pt;
  t: V;
  kind: V<WallKind>;
  material: V<Masonry>;
  /** الجدار تحت جسر ⇐ ارتفاعه الصافي = ارتفاع الطابق − عمق الجسر */
  underBeam: V<boolean>;
  /** مصدر هندسة الجدار نفسها (الموقع والطول) */
  geo: V<true>;
};

export type OpeningType = "door" | "window" | "opening";
export type OpeningRole = "normal" | "main" | "bath";

export type QOpening = {
  id: string;
  wallId: string;
  type: OpeningType;
  role: OpeningRole;
  /** رمز المخطط (D1, W2...) */
  code?: string;
  /** بُعد مركز الفتحة عن بداية محور الجدار a */
  at: number;
  width: V;
  height: V;
  /** منسوب الجلسة (0 للأبواب) */
  sill: V;
  geo: V<true>;
};

export type QColumn = { id: string; c: Pt; w: V; d: V; geo: V<true> };

export type WetKind = "bath" | "kitchen";
export type FloorFinish = "ceramic" | "porcelain" | "terrazzo" | "none";
export const floorFinishLabels: Record<FloorFinish, string> = { ceramic: "سيراميك", porcelain: "بورسلين", terrazzo: "كاشي موزائيك", none: "بلا تبليط" };

export type QRoom = {
  id: string;
  name: string;
  /** الحدود الصافية (الوجه الداخلي للجدران) */
  polygon: Pt[];
  wet: V<WetKind | null>;
  floor: V<FloorFinish>;
  /** الفتحات الواقعة على حدود الغرفة */
  openingIds: string[];
  /** أطوال حدود الغرفة المفتوحة على غرفة أخرى بلا جدار (فتحات مرور بلا باب) بالمتر — لا بياض عليها ولا وزرة */
  openLen?: number;
  /** طول مكتب المطبخ (للمطابخ فقط)؛ null ⇐ نسبة من المحيط */
  counterLength?: V | null;
  geo: V<true>;
};

export type QFooting = { id: string; code?: string; l: V; w: V; h: V; count: V };
/** أساس شريطي أو جسر أرضي: محور وعرض وعمق */
export type QStrip = { id: string; a: Pt; b: Pt; w: V; d: V; kind: "strip" | "groundBeam" };
export type QRaft = { l: V; w: V; h: V };
export type QBeam = { id: string; clearLength: V; w: V; d: V };
export type QStair = { id: string; steps: V; width: V; riser: V; tread: V; waist: V; landingArea: V };

export type ElementKey = "footings" | "strips" | "raft" | "groundBeams" | "columns" | "beams" | "slab" | "stairs" | "lintels";
export const elementLabels: Record<ElementKey | "blinding", string> = {
  footings: "القواعد المنفصلة",
  strips: "الأسس الشريطية",
  raft: "الحصيرة",
  groundBeams: "الجسور الأرضية",
  blinding: "خرسانة النظافة",
  columns: "الأعمدة",
  beams: "الجسور",
  slab: "السقف",
  stairs: "الدرج",
  lintels: "الأعتاب",
};
export type SimpleSpec = {
  include: Partial<Record<ElementKey, boolean>>;
  /** أعمدة مُدخلة يدوياً (العدد لكل طابق والمقطع) — تُستعمل بدل المكتشفة إن وُجدت */
  columns?: { count: number; w: number; d: number } | null;
  /** خرسانة النظافة تحت الأساس — تُحسب فقط إذا أضافها المستخدم */
  blinding?: boolean;
};

export type RebarRow = { dia: number; count: number; length: number };

/* ───────────── تفاصيل التسليح التي يدخلها المستخدم (ديسمبر 2026) ─────────────
 * كل القيم من المستخدم أو المخطط الإنشائي؛ null أو غياب الحقل = غير معروف ⇐ لا يُحسب العنصر ويُذكر ما ينقص.
 * الوحدات: القطر بالملم، التباعد بالمتر، أبعاد مقاطع الأعمدة والجسور بالسم، الأطوال بالمتر، الغطاء بالسم. */
export type BarN = { n?: number | null; d?: number | null };
export type BarS = { d?: number | null; s?: number | null };
export type RebarInput = {
  general?: { cover?: number | null; lap?: number | null; anchor?: number | null; hook?: number | null; stock?: number | null };
  strips?: { length?: number | null; width?: number | null; long?: BarN; trans?: BarS };
  footings?: { name?: string; count?: number | null; l?: number | null; w?: number | null; x?: BarS; y?: BarS }[];
  raft?: { l?: number | null; w?: number | null; bottomX?: BarS; bottomY?: BarS; topX?: BarS; topY?: BarS };
  slab?: { bottomX?: BarS; bottomY?: BarS; topX?: BarS; topY?: BarS };
  columns?: { name?: string; count?: number | null; b?: number | null; h?: number | null; height?: number | null; long?: BarN; tie?: BarS }[];
  beams?: { name?: string; kind?: "beams" | "groundBeams"; length?: number | null; b?: number | null; h?: number | null; top?: BarN; bottom?: BarN; tie?: BarS }[];
  lintels?: { long?: BarN };
  stairs?: { name?: string; count?: number | null; width?: number | null; length?: number | null; main?: BarS; dist?: BarS }[];
};

export type QModel = {
  v: 1;
  name: string;
  floor: { height: V; slab: V; beamDepth: V; count: V };
  /** البصمة الخارجية للمبنى */
  footprint: { polygon: Pt[]; geo: V<true> } | null;
  walls: QWall[];
  openings: QOpening[];
  columns: QColumn[];
  rooms: QRoom[];
  foundations: {
    type: V<"isolated" | "strip" | "raft">;
    depth: V;
    footings: QFooting[];
    strips: QStrip[];
    raft: QRaft | null;
    /** حجم البناء تحت منسوب الأرض الطبيعية (إن وُجد) */
    belowGradeMasonry: V;
  };
  beams: QBeam[];
  /** فتحات السقف (درج، منور) */
  slabVoids: { name: string; polygon: Pt[] }[];
  stairs: QStair[];
  /** جداول التسليح المقروءة من المخطط (تتقدم على النسب التقديرية) */
  rebarSchedules: Partial<Record<ElementKey, RebarRow[]>>;
  /** تفاصيل التسليح المُدخلة (تتقدم على النسب التقديرية؛ جدول التسليح المقروء يتقدم عليها) */
  rebar?: RebarInput;
  fence: { length: V; height: V; t: V; material: V<Masonry> } | null;
  /**
   * طريقة العناصر (شاشة الحصر): يُحسب فقط ما أضافه المستخدم من العناصر الإنشائية،
   * والحديد = حجم العنصر × نسبة كغم/م³ + الهدر، والطابوق = المساحة الصافية × معدل المتر المربع.
   * غيابه = الطريقة الكاملة السابقة (كل العناصر المكتشفة، والحديد بالتفاصيل أو تقدير للاسترشاد).
   */
  simple?: SimpleSpec;
  readyMix: V<boolean>;
  claddingArea: V;
};

/* ───────────── المخرجات ───────────── */

export type Unit = "م" | "م²" | "م³" | "كغم" | "طن" | "كيس" | "قطعة" | "لتر";

export type Line = {
  key: string;
  title: string;
  unit: Unit;
  /** الكمية قبل الهدر */
  net: number;
  wastePct: number;
  /** الكمية النهائية = net × (1 + الهدر) */
  qty: number;
  src: Src;
  conf: number | null;
  /** المعادلة بالأرقام */
  formula: string;
  /** أرقام العناصر في المخطط المرجعي */
  refs: string[];
  note?: string;
  /** تقدير أولي (مثل الحديد بلا جدول تسليح) */
  estimate?: boolean;
};

export type Cell = string | number | { v: string | number; src?: Src; conf?: number | null };
export type Table = { key: string; title: string; columns: { key: string; label: string; unit?: Unit }[]; rows: Record<string, Cell>[] };

export type SectionKey = "walls" | "openings" | "rooms" | "finishes" | "insulation" | "concrete" | "rebar" | "earth" | "summary";
export const sectionTitles: Record<SectionKey, string> = {
  walls: "الجدران والبناء",
  openings: "الأبواب والشبابيك",
  rooms: "الغرف والفضاءات",
  finishes: "التشطيبات",
  insulation: "العزل",
  concrete: "الخرسانة",
  rebar: "حديد التسليح",
  earth: "أعمال التربة",
  summary: "ملخص المشروع",
};

export type Section = { key: SectionKey; title: string; tables: Table[]; lines: Line[] };

export type Indicator = { key: string; label: string; unit: string; value: number; min: number; max: number; ok: boolean };

export type BoqItem = { no: string; description: string; unit: Unit; qty: number; src: Src; conf: number | null; note: string; section: SectionKey };

export type QResult = {
  configVersion: string;
  builtArea: { perFloor: number; floors: number; total: number; src: Src; conf: number | null };
  sections: Section[];
  boq: BoqItem[];
  indicators: Indicator[];
  warnings: string[];
};
