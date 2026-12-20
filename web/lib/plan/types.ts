/**
 * نموذج البيانات الموحد لمحرك تحليل المخططات.
 *
 * الطبقات منفصلة:
 *  1. قارئ الملفات (readers/) ⇐ «رسم» Drawing: خطوط وأقواس ونصوص وأبعاد بوحدات الملف الأصلية.
 *  2. محرك استخراج الهندسة (extract/) ⇐ «هندسة المخطط» PlanGeometry: جدران وفتحات وفضاءات بمعرّفات مستقلة.
 *  3. محرك المعادلات (formulas.ts) ⇐ أطوال ومساحات وأحجام بالمتر يستهلكها محرك حصر الكميات (lib/takeoff).
 *
 * الإحداثيات كلها بوحدات الرسم (وحدة CAD أو نقطة PDF أو بكسل)، ومحور y للأسفل كالشاشة.
 * التحويل إلى المتر عبر معامل المعايرة metersPerUnit فقط — فتعديل المعايرة يعيد حساب كل القياسات.
 */

export type Pt = { x: number; y: number };

/* ───────────── الرسم (مخرجات قارئ الملفات) ───────────── */

export type Seg = { a: Pt; b: Pt; layer?: string; fill?: boolean };
export type Arc = { c: Pt; r: number; a0: number; a1: number; layer?: string };
export type Txt = { s: string; p: Pt; h: number; rot: number; layer?: string };
/** بُعد CAD: نقطتا القياس والقيمة المكتوبة (بوحدات الرسم بعد معامل البعد) */
export type Dim = { a: Pt; b: Pt; value: number; text?: string };

/** مرجع بلوك CAD (باب، شباك، أثاث...) بعد التحويل: الاسم ومحيطه */
export type BlockRef = { name: string; p: Pt; rot: number; bbox: { x0: number; y0: number; x1: number; y1: number }; layer?: string };

/** مخطط منفصل داخل ملف متعدد المخططات: صندوقه بوحدات الرسم الأصلية وخطوط مبسطة للمعاينة */
export type SheetInfo = {
  title: string | null;
  spaces: string[];
  box: { x0: number; y0: number; x1: number; y1: number };
  outline: number[];
  segs: number;
};

export type ReaderKind = "cad" | "pdf-vector" | "pdf-raster" | "image";

export type Drawing = {
  kind: ReaderKind;
  /** وحدة الرسم: unitless لـ CAD، pt لـ PDF، px للصور */
  unit: "cad" | "pt" | "px";
  /** رمز وحدات CAD من رأس الملف ($INSUNITS) — للتحقق فقط، فكثير من الملفات تضبطه خطأ */
  insUnits?: number;
  segs: Seg[];
  /** المضلعات المملوءة كما رُسمت (PDF): كل مسار فرعي مملوء مضلعٌ مستقل — تُقرأ منه الجدران المهشّرة مباشرة */
  fills?: Pt[][];
  arcs: Arc[];
  texts: Txt[];
  dims: Dim[];
  blocks: BlockRef[];
  bbox: { x0: number; y0: number; x1: number; y1: number };
  /** للصور والـ PDF المصوّر: أبعاد الصورة بالبكسل */
  raster?: { width: number; height: number };
  /**
   * ملف فيه عدة مخططات منفصلة (لوحة أوتوكاد بعشرات المساقط، أو صفحة PDF بمسقطين):
   * كل مخطط «صفحة» مستقلة، و page رقم المخطط المختار. فارغة إذا كان فيه مخطط واحد.
   */
  sheets?: SheetInfo[];
  /** عدد صفحات الملف (PDF) ورقم الصفحة المقروءة */
  pages?: number;
  page?: number;
  warnings: string[];
};

/* ───────────── القياس والثقة ───────────── */

/** مصدر القياس — بالترتيب من الأقوى إلى الأضعف */
export type MeasureSource = "dimension" | "cad" | "calibrated" | "estimated" | "manual";
export type ReviewStatus = "pending" | "approved";

export type Measure = {
  source: MeasureSource;
  /** طريقة الاستخراج بالتفصيل (نص عربي قصير) */
  method: string;
  status: ReviewStatus;
  /**
   * مستوى الثقة يُحسب فعلياً فقط حين يوجد ما يُقاس عليه (مثل نسبة الأبعاد المكتوبة المطابقة للمعايرة).
   * null = لا يمكن حسابه — ولا تُعرض نسبة شكلية.
   */
  confidence: number | null;
  /** سبب عدم التأكد إن وجد */
  reason?: string;
};

export const sourceLabels: Record<MeasureSource, string> = {
  dimension: "من بُعد مكتوب",
  cad: "من ملف CAD",
  calibrated: "قياس بعد المعايرة",
  estimated: "تقديري",
  manual: "مُدخل يدوياً",
};

/* ───────────── المعايرة ───────────── */

export type CalibrationMethod = "cad-dimensions" | "dimension-text" | "scale-text" | "cad-units" | "manual" | "none";

export type Calibration = {
  /** متر لكل وحدة رسم. null = المقياس غير معروف ⇐ لا تُنتج قياسات */
  metersPerUnit: number | null;
  method: CalibrationMethod;
  /** وحدة الأبعاد المكتوبة كما استُنتجت */
  dimUnit: "m" | "cm" | "mm" | null;
  scaleText?: string;
  /** التحقق من توافق الأبعاد: كم بُعداً مكتوباً فُحص وكم طابق المعايرة وأكبر خطأ نسبي */
  checks: { total: number; matched: number; maxErrPct: number | null };
  /** خط المعايرة اليدوية: نقطتان والمسافة الحقيقية بينهما */
  reference?: { a: Pt; b: Pt; meters: number };
  status: ReviewStatus;
  note: string;
};

/* ───────────── عناصر المخطط ───────────── */

export type WallKind = "external" | "internal" | "party" | "double";
export const wallKindLabels: Record<WallKind, string> = {
  external: "خارجي",
  internal: "داخلي",
  party: "مشترك مع الجار",
  double: "مزدوج",
};

export type Wall = {
  id: string;
  regionId: string;
  /** خط محور الجدار بوحدات الرسم */
  a: Pt;
  b: Pt;
  /** السماكة بوحدات الرسم كما استُخرجت */
  thickness: number;
  kind: WallKind;
  /** تعديلات يدوية بالمتر (تتقدم على القيم المستخرجة) */
  lengthM?: number | null;
  thicknessM?: number | null;
  /** الارتفاع بالمتر؛ null = صافي ارتفاع الطابق */
  heightM?: number | null;
  m: Measure;
};

export type OpeningType = "door" | "window" | "vent" | "opening";
export const openingLabels: Record<OpeningType, string> = { door: "باب", window: "شباك", vent: "فتحة تهوية", opening: "فتحة" };

export type Opening = {
  id: string;
  wallId: string;
  type: OpeningType;
  /** موقع مركز الفتحة على محور الجدار (0..1 من a إلى b) */
  t: number;
  /** العرض بوحدات الرسم كما استُخرج */
  width: number;
  widthM?: number | null;
  /** الارتفاع وجلسة الشباك بالمتر (نادراً ما تُكتب في المسقط ⇐ من المكتبة غالباً) */
  heightM: number;
  sillM: number;
  /** باب يفتح على الخارج (على جدار خارجي) */
  external: boolean;
  m: Measure;
  /** مصدر الارتفاع منفصل عن العرض */
  heightSource: MeasureSource;
};

export type SpaceUse =
  | "reception"
  | "living"
  | "bedroom"
  | "kitchen"
  | "bathroom"
  | "corridor"
  | "stairs"
  | "garage"
  | "outdoor"
  | "storage"
  | "other";

/** تصنيف التشطيبات لكل فضاء: ما الذي يُحسب له */
export type Finishes = {
  /** أرضيات (سيراميك/بورسلين) */
  floor: boolean;
  /** لبخ وصبغ السقف */
  ceiling: boolean;
  /** لبخ وصبغ الجدران الداخلية */
  walls: boolean;
  /** تكسية جدران (حمامات ومطابخ) */
  wallTiles: boolean;
  /** عزل مائي للأرضية */
  waterproof: boolean;
};

export type PlanSpace = {
  id: string;
  regionId: string;
  name: string;
  use: SpaceUse;
  /** الحدود الصافية (الوجه الداخلي للجدران) بوحدات الرسم */
  polygon: Pt[];
  /** ارتفاع بالمتر؛ null = صافي ارتفاع الطابق */
  heightM?: number | null;
  /** فراغ مفتوح (منور، فتحة درج في الطابق الأعلى): لا أرضية ولا سقف */
  void: boolean;
  finishes: Finishes;
  wallIds: string[];
  openingIds: string[];
  /** أبعاد مكتوبة داخل الفضاء (مثل 4×3.5) إن وُجدت — للتحقق */
  annotated?: { a: number; b: number } | null;
  m: Measure;
};

/** منطقة في الملف تمثل مسقط طابق واحد (قد يحوي الملف عدة مساقط) */
export type Region = {
  id: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
  /** عنوان المسقط المقروء من الملف إن وجد */
  title: string;
  /** الطابق المرتبط من بيانات المشروع (يحدده المستخدم أو يُقترح من العنوان) */
  floorId: string | null;
  /** المسقط مستبعد (واجهة، مقطع، موقع عام...) */
  excluded: boolean;
};

export type PlanGeometry = {
  v: 1;
  planId: string;
  reader: ReaderKind;
  calibration: Calibration;
  regions: Region[];
  walls: Wall[];
  openings: Opening[];
  spaces: PlanSpace[];
  /** ملاحظات المحلل للمراجع */
  issues: string[];
  analyzedAt: string;
  updatedAt: string;
  /** اعتماد القياسات (من المستخدم أو مهندس المنصة) */
  approvedAt?: string | null;
  approvedBy?: "owner" | "staff" | null;
  /** إصدار المحلل — لإعادة التحليل عند تطويره */
  engine: string;
};

/** نتيجة التحليل المخزنة: الرسم المبسط (للعرض) + الهندسة */
export type PlanAnalysis = {
  drawing: Drawing;
  geometry: PlanGeometry;
};
