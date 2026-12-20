import { brand } from "@/lib/brand";
import { supportPhone } from "@/lib/market/nav";

/**
 * محركات البحث — مصدر واحد لعنوان الموقع الأساسي والبيانات المنظمة.
 * SITE_URL (اختياري): العنوان الأساسي للموقع؛ الافتراضي https://iesiraq.com.
 * النسخة الأساسية بدون www؛ طلبات www تُحوَّل إليها في proxy.ts.
 */
export const SITE_URL = (process.env.SITE_URL || "https://iesiraq.com").replace(/\/+$/, "");

/** عبارات البحث التي نريد أن تظهر بها المنصة */
export const SEO_KEYWORDS = [
  brand.name,
  brand.fullName,
  "منصة الحلول الهندسية",
  "منصة هندسية",
  "منصة خدمات هندسية العراق",
  "الخدمات الهندسية في العراق",
  "مهندس مدني",
  "مكاتب هندسية في العراق",
  "تصميم خارطة بيت",
  "حصر الكميات",
  "كلفة البناء في العراق",
  "عقود هندسية",
  "وظائف هندسية في العراق",
  "IES",
  "IES Iraq",
  brand.latinName,
];

/** البيانات المنظمة (JSON-LD): تعرّف Google باسم المنصة وشعارها ووسيلة التواصل، وتربط الاسم العربي بالإنجليزي */
export function siteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: brand.fullName,
        alternateName: [brand.name, brand.short, brand.latinName, `${brand.short} Iraq`],
        url: SITE_URL,
        logo: `${SITE_URL}/brand/app-icon/IES_app-icon_dark_512.png`,
        image: `${SITE_URL}/opengraph-image.png`,
        description: brand.description,
        areaServed: { "@type": "Country", name: "Iraq" },
        contactPoint: {
          "@type": "ContactPoint",
          telephone: supportPhone.tel,
          contactType: "customer service",
          areaServed: "IQ",
          availableLanguage: ["Arabic", "English"],
        },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: brand.fullName,
        alternateName: [brand.name, brand.short, brand.latinName],
        url: SITE_URL,
        inLanguage: "ar-IQ",
        publisher: { "@id": `${SITE_URL}/#organization` },
        potentialAction: {
          "@type": "SearchAction",
          target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/search?q={search_term_string}` },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };
}

/** يحوّل JSON-LD إلى نص آمن داخل <script> (يمنع إغلاق الوسم من داخل البيانات) */
export const jsonLdText = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
