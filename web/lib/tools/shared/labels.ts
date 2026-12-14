import type { Governorate, PriceKey } from "@/config/tools";

/** أسماء عربية لمفاتيح الإعدادات (عرض فقط) */

export const GOVERNORATE_AR: Record<Governorate, string> = {
  baghdad: "بغداد",
  basra: "البصرة",
  nineveh: "نينوى",
  erbil: "أربيل",
  najaf: "النجف",
  karbala: "كربلاء",
  dhiqar: "ذي قار",
  maysan: "ميسان",
  babil: "بابل",
  kirkuk: "كركوك",
  anbar: "الأنبار",
  diyala: "ديالى",
  wasit: "واسط",
  qadisiyah: "القادسية",
  muthanna: "المثنى",
  salahaddin: "صلاح الدين",
  duhok: "دهوك",
  sulaymaniyah: "السليمانية",
};

export const MATERIAL_AR: Record<PriceKey, string> = {
  rebar_ton: "حديد التسليح",
  cement_ton: "السمنت",
  brick_1000: "الطابوق",
  block_1000: "البلوك",
  sand_m3: "الرمل",
  gravel_m3: "الحصى",
  readymix_c25_m3: "خرسانة جاهزة C25",
  formwork_misc_unit: "القالب والمواد المساعدة",
  labor_skeleton_m2: "أجور الهيكل",
  labor_worker_day: "يومية العامل",
  labor_mason_day: "يومية الخلفة",
  finish_economic_m2: "التشطيب الاقتصادي",
  finish_medium_m2: "التشطيب المتوسط",
  finish_luxury_m2: "التشطيب الفاخر",
  tile_porcelain_m2: "بلاط بورسلين",
  paint_l: "الصبغ",
  gypsum_bag: "الجص",
};

export type PriceSource = "supplier" | "platform" | "user";
export const SOURCE_AR: Record<PriceSource, string> = { supplier: "مورد موثّق", platform: "فريق المنصة", user: "مستخدم" };

export const CITY_AR: Record<string, string> = {
  basra: "البصرة",
  baghdad: "بغداد",
  nasiriyah: "الناصرية",
  najaf: "النجف",
  mosul: "الموصل",
  erbil: "أربيل",
  kirkuk: "كركوك",
};
