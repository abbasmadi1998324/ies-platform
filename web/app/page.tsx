import { EngineersV2, HeroV2, JoinBand, ServicesV2, StepsV2, ToolsV2, WhyV2 } from "@/components/home/HomeV2";

/**
 * الصفحة الرئيسية — الهوية الرسمية (ديسمبر 2026).
 * الترتيب: القسم الرئيسي وصندوق «ابدأ طلبك» ← الخدمات الهندسية ← إجراءات الطلب ← لماذا المنصة ←
 * الأدوات الهندسية ← المهندسون والشركات الموثّقون ← صندوق الانضمام ← التذييل.
 * الأقسام السابقة ما زالت في components/home/MarketHome.tsx، والصفحة الأقدم في /legacy/home.
 */
export default function Home() {
  return (
    <>
      {/* علامة للتذييل: شريط «هل لديك مشروع هندسي؟» يُخفى هنا لأن الصفحة فيها دعوتها الخاصة */}
      <span data-home hidden />
      <HeroV2 />
      <ServicesV2 />
      <StepsV2 />
      <WhyV2 />
      <ToolsV2 />
      <EngineersV2 />
      <JoinBand />
    </>
  );
}
