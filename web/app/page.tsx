import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import { EngineersV2, HeroV2, JoinBand, ServicesV2, StepsV2, ToolsV2, WhyV2 } from "@/components/home/HomeV2";
import MobileHome from "@/components/home/MobileHome";

/**
 * الصفحة الرئيسية — الهوية الرسمية (ديسمبر 2026).
 * الترتيب: القسم الرئيسي وصندوق «ابدأ طلبك» ← الخدمات الهندسية ← إجراءات الطلب ← لماذا المنصة ←
 * الأدوات الهندسية ← المهندسون والشركات الموثّقون ← صندوق الانضمام ← التذييل.
 * الأقسام السابقة ما زالت في components/home/MarketHome.tsx، والصفحة الأقدم في /legacy/home.
 */
/** عنوان الصفحة الرئيسية: يبدأ بالاسم الكامل «منصة الحلول الهندسية المتكاملة» لأنه ما يكتبه الناس في البحث */
export const metadata: Metadata = {
  title: { absolute: `${brand.fullName} ${brand.short} | خدمات هندسية في العراق` },
  description: `${brand.fullName} (${brand.short}): ${brand.description}`,
  alternates: { canonical: "/" },
};

export default function Home() {
  return (
    <>
      {/* علامة للتذييل: شريط «هل لديك مشروع هندسي؟» يُخفى هنا لأن الصفحة فيها دعوتها الخاصة */}
      <span data-home hidden />
      {/* الجوال: واجهة بأسلوب التطبيقات (أبرز الخدمات والأدوات بداخلها)، فيُخفى القسم الرئيسي وقسما الخدمات والأدوات المكرران */}
      <MobileHome />
      <div className="max-lg:hidden">
        <HeroV2 />
        <ServicesV2 />
      </div>
      <StepsV2 />
      <WhyV2 />
      <div className="max-lg:hidden">
        <ToolsV2 />
      </div>
      <EngineersV2 />
      <JoinBand />
    </>
  );
}
