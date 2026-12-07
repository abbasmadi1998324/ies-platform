/** قراءة آمنة لمعاملات البحث (string | string[] | undefined) */
export type SP = Record<string, string | string[] | undefined>;
export const one = (sp: SP, k: string, max = 80) => {
  const v = sp[k];
  const s = (Array.isArray(v) ? v[0] : v)?.trim();
  return s ? s.slice(0, max) : undefined;
};
