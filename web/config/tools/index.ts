import defaults from "./iraq-defaults.json";

/**
 * إعدادات قسم «الأدوات» — كل معامل هندسي وكل مدينة وجهاز ومعامل سعر موجود في iraq-defaults.json فقط.
 * - هذا الملف هو الإصدار 0. الإدارة تُنشئ إصدارات كاملة جديدة (جدول tool_config_versions) من لوحة «إعدادات الأدوات».
 * - المحركات (lib/tools/<tool>/engine.ts) دوال صافية تستقبل الإعدادات كمعامل، ولا تحتوي أرقاماً هندسية.
 * - الأسعار في prices قيمها null عمداً: السعر الفعلي يأتي من مؤشر الأسعار (price_reports) فقط.
 * - test_prices ليست هنا: موجودة في tests/tools/test-prices.json للاختبارات فقط.
 */

export type ToolConfig = typeof defaults;
export type Coefficients = ToolConfig["coefficients"];
export type PriceKey = keyof ToolConfig["prices"];
export type Governorate = keyof ToolConfig["governorates"];
export type City = Exclude<keyof ToolConfig["cities"], `$${string}`>;
export type PriceIndexConfig = ToolConfig["price_index"];

export const DEFAULT_TOOL_CONFIG: ToolConfig = defaults;
export const DEFAULT_CONFIG_VERSION = 0;

/** الإعدادات المستعملة في حساب مع رقم إصدارها (يُحفظ مع كل نتيجة) */
export type ResolvedToolConfig = { version: number; data: ToolConfig };

export const PRICE_KEYS = Object.keys(defaults.prices) as PriceKey[];
export const GOVERNORATES = Object.keys(defaults.governorates) as Governorate[];
