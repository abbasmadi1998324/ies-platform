/**
 * قاموس المصطلحات المحلية لأعمال البناء في العراق.
 *
 * - label: التسمية المتداولة في السوق العراقي، وهي التي تظهر في الواجهة وفي العقد.
 * - technical: الاسم الفني الاختياري (يظهر بين قوسين إذا فعّل المستخدم خيار "إظهار الأسماء الفنية").
 * - synonyms: تسميات أخرى للعمل نفسه (للبحث ولتوضيح المقصود).
 * - regional: تسمية بديلة في محافظة معيّنة (المفتاح = رمز المحافظة كما في قائمة المحافظات).
 *
 * لإضافة مصطلح أو تعديل تسمية: عدّل هذا الملف فقط، ولا حاجة لتعديل الفهرس أو صيغة العقد.
 * التسميات الإقليمية فارغة حالياً عن قصد: لا نضيف تسمية لمحافظة إلا بعد التأكد منها من أهل المهنة فيها.
 */
export type Term = {
  label: string;
  technical?: string;
  synonyms?: string[];
  regional?: Record<string, string>;
};

export const terms = {
  /* التحضيرات */
  site_clearing: { label: "تهيئة الموقع وتنظيفه", technical: "Site Clearance", synonyms: ["تنظيف الأرض", "رفع المخلفات القديمة"] },
  setting_out: { label: "تخطيط الأرض (التأشير)", technical: "Setting Out" },
  soil_test: { label: "فحص التربة", technical: "Soil Investigation" },
  excavation: { label: "الحفريات", technical: "Excavation", synonyms: ["الحفر"] },
  backfill: { label: "الدفن والحدل", technical: "Backfilling & Compaction", synonyms: ["الردم", "الرص"] },

  /* الأسس */
  blinding: { label: "صبة النظافة", technical: "Blinding Concrete", synonyms: ["الخرسانة العادية تحت الأسس"] },
  footings: { label: "الأسس", technical: "Footings", synonyms: ["الأساسات", "القواعد"] },
  tie_beams: { label: "الجسور الرابطة (الجسر الأرضي)", technical: "Tie Beams / Ground Beams", synonyms: ["الميدات"] },
  foundation_insulation: { label: "عزل الأسس بالقير", technical: "Foundation Waterproofing", synonyms: ["تقيير الأسس"] },
  anti_termite: { label: "مكافحة الأرضة", technical: "Anti-Termite Treatment", synonyms: ["رش التربة"] },

  /* الهيكل */
  columns: { label: "الأعمدة", technical: "Columns", synonyms: ["العامود", "العواميد"] },
  beams: { label: "الجسور", technical: "Beams", synonyms: ["الجسر", "الكمرات"] },
  slabs: { label: "السقوف", technical: "Slabs", synonyms: ["الصبّة", "البلاطة"] },
  slab_solid: { label: "السقف الكونكريتي المصبوب", technical: "Solid R.C. Slab", synonyms: ["الصبّة الكونكريتية"] },
  slab_hordi: { label: "سقف الهوردي", technical: "Hollow Block (Ribbed) Slab", synonyms: ["الهوردي"] },
  slab_shilman: { label: "سقف الشيلمان والطابوق", technical: "Steel Joist & Brick Jack-Arch Roof", synonyms: ["الشيلمان", "العكادة"] },
  slab_conduits: { label: "تمديد أنابيب الكهرباء داخل السقوف قبل الصب", technical: "Embedded Electrical Conduits" },
  stairs: { label: "الدرج", technical: "Staircase", synonyms: ["السلّم"] },
  ground_slab: { label: "الدكّة (أرضية الطابق الأرضي)", technical: "Ground Floor Slab on Grade" },

  /* البناء */
  brick: { label: "البناء بالطابوق", technical: "Brick Masonry", synonyms: ["الطابوق", "الآجر"] },
  block: { label: "البناء بالبلوك أو الثرمستون", technical: "Block Masonry", synonyms: ["البلوك", "الثرمستون"] },
  lintels: { label: "الأعتاب فوق الأبواب والشبابيك", technical: "Lintels", synonyms: ["الحطّة"] },
  parapet: { label: "ستارة السطح", technical: "Parapet Wall", synonyms: ["سياج السطح"] },
  boundary_wall: { label: "السياج الخارجي", technical: "Boundary Wall", synonyms: ["السور", "الحايط الخارجي"] },

  /* السطح */
  roof_insulation: { label: "عزل السطح المائي والحراري", technical: "Roof Waterproofing & Thermal Insulation", synonyms: ["تقيير السطح", "الرول"] },
  roof_slope: { label: "تحدير السطح والمرازيب", technical: "Roof Screed to Falls & Rainwater Outlets", synonyms: ["الميول", "تصريف مياه الأمطار"] },
  roof_finish: { label: "تبليط السطح", technical: "Roof Tiling" },

  /* اللبخ */
  plaster_internal: { label: "اللبخ الداخلي", technical: "Internal Plastering", synonyms: ["الجص", "البورك", "اللياسة الداخلية"] },
  plaster_external: { label: "اللبخ الخارجي بالسمنت", technical: "External Cement Render", synonyms: ["اللياسة الخارجية"] },

  /* الأرضيات */
  floor_screed: { label: "فرشة التسوية تحت التبليط", technical: "Floor Screed", synonyms: ["الفرشة", "الرمل والسمنت"] },
  floor_kashi: { label: "التبليط بالكاشي", technical: "Terrazzo / Cement Tiles", synonyms: ["الكاشي الموزائيك"] },
  floor_ceramic: { label: "التبليط بالسيراميك أو البورسلين", technical: "Ceramic / Porcelain Floor Tiles" },
  floor_marble: { label: "التبليط بالمرمر", technical: "Marble Flooring", synonyms: ["الرخام"] },
  skirting: { label: "الوزرة", technical: "Skirting" },

  /* الجدران والسقوف */
  wall_ceramic: { label: "سيراميك الجدران (الحمامات والمطبخ)", technical: "Wall Tiling" },
  paint: { label: "الأصباغ", technical: "Painting", synonyms: ["الصبغ", "الدهانات"] },
  false_ceiling: { label: "السقف الثانوي", technical: "False / Suspended Ceiling", synonyms: ["الجبس بورد", "السقف المعلّق"] },
  cornices: { label: "الكرانيش والديكورات", technical: "Cornices & Decorative Work", synonyms: ["الكرنيش"] },

  /* الأبواب والشبابيك */
  doors_internal: { label: "الأبواب الداخلية", technical: "Internal Doors" },
  doors_external: { label: "الأبواب الخارجية وباب الكراج", technical: "External & Garage Doors" },
  windows: { label: "الشبابيك", technical: "Windows", synonyms: ["الشبّاك"] },
  grills: { label: "الحمايات الحديدية", technical: "Window Security Grills", synonyms: ["الحماية"] },
  railing: { label: "الدرابزين", technical: "Handrail / Balustrade", synonyms: ["محجّر الدرج"] },

  /* الكهرباء */
  elec_conduits: { label: "تأسيس الكهرباء (الأنابيب والعلب)", technical: "Conduits & Boxes", synonyms: ["التأسيس"] },
  elec_wiring: { label: "سحب الوايرات", technical: "Wiring", synonyms: ["الأسلاك", "الكيبلات"] },
  elec_accessories: { label: "البريزات والسويچات", technical: "Sockets & Switches", synonyms: ["المآخذ", "المفاتيح"] },
  elec_board: { label: "البورد والقواطع", technical: "Distribution Board & Breakers", synonyms: ["لوحة التوزيع", "الجوزات"] },
  elec_earthing: { label: "الإرثنك", technical: "Earthing System", synonyms: ["التأريض"] },
  elec_lighting: { label: "الإنارة (الثريات واللمبات)", technical: "Light Fittings" },
  elec_changeover: { label: "سويچ التحويل بين الوطنية والمولدة", technical: "Changeover Switch", synonyms: ["سويچ الأمبير"] },

  /* الصحيات */
  water_supply: { label: "تأسيس الماء (الأنابيب)", technical: "Water Supply Piping" },
  drainage: { label: "تأسيس المجاري", technical: "Drainage Piping", synonyms: ["الصرف الصحي"] },
  sanitary: { label: "الأدوات الصحية (المغاسل والمرافق والخلاطات)", technical: "Sanitary Fixtures" },
  septic: { label: "السبتك تانك", technical: "Septic Tank", synonyms: ["خزان التحليل", "البالوعة"] },
  water_tanks: { label: "خزانات الماء والماطور", technical: "Water Tanks & Pump", synonyms: ["التانكي", "المضخة"] },
  heaters: { label: "السخانات", technical: "Water Heaters", synonyms: ["الهيتر"] },

  /* أعمال أخرى */
  ac_prep: { label: "تأسيس السبلت (الأنابيب والتصريف)", technical: "Split A/C Pre-installation" },
  facade: { label: "الواجهة", technical: "Facade Cladding", synonyms: ["الحلان", "الكلادينك", "الشتايكر"] },
  kitchen: { label: "المطبخ (الكاونترات)", technical: "Kitchen Cabinets" },
  yard_paving: { label: "تبليط الحديقة والممرات", technical: "External Paving", synonyms: ["المقرنص", "الإنترلوك"] },
} satisfies Record<string, Term>;

export type TermKey = keyof typeof terms;

/** التسمية المعتمدة للعمل، مع مراعاة تسمية المحافظة إن وُجدت */
export function term(key: string, governorate?: string | null): Term & { label: string } {
  const entry = (terms as Record<string, Term>)[key];
  if (!entry) return { label: key };
  const regional = governorate ? entry.regional?.[governorate] : undefined;
  return regional ? { ...entry, label: regional } : entry;
}
