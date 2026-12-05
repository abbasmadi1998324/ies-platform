/** تنسيق التواريخ والأرقام بتوقيت بغداد وبأرقام واضحة */
const dateTime = new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Baghdad" });
const dateOnly = new Intl.DateTimeFormat("ar-IQ-u-nu-latn", { dateStyle: "medium", timeZone: "Asia/Baghdad" });

export const fmtDateTime = (d: Date | string | null | undefined) => (d ? dateTime.format(new Date(d)) : "—");
export const fmtDate = (d: Date | string | null | undefined) => (d ? dateOnly.format(new Date(d)) : "—");
export const fmtIqd = (n: number) => `${n.toLocaleString("en-US")} د.ع`;

export const roleLabels = { client: "عميل", engineer: "مهندس", admin: "الإدارة" } as const;
